[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)] [string] $OrigenQa,
    [Parameter(Mandatory = $true)] [string] $ShaMaestro,
    [Parameter(Mandatory = $true)] [string] $DirectorioTrabajo,
    [ValidateNotNullOrEmpty()] [string] $RutaActaAccess = '.superpowers/sdd/2026-11-25-restauracion-soporte-ia/access-qa-origin.json',
    [switch] $OmitirGradle,
    [switch] $PermitirArbolSucioEnPrueba,
    [switch] $PermitirOrigenSinteticoEnPrueba
)

$ErrorActionPreference = 'Stop'

if ($ShaMaestro -cnotmatch '\A[0-9a-fA-F]{40}\z') {
    throw 'ShaMaestro debe tener exactamente 40 caracteres hexadecimales.'
}

function Convertir-OrigenHttps([string] $Valor, [string] $Nombre) {
    # Admitir solo una autoridad HTTPS, con una barra final opcional.
    $uri = $null
    if ($Valor -notmatch '\Ahttps://(?:[a-z0-9.-]+|\[[0-9a-f:.]+\])(?::[0-9]+)?/?\z' -or
        -not [Uri]::TryCreate($Valor, [UriKind]::Absolute, [ref] $uri) -or
        $uri.Scheme -ne 'https' -or $uri.UserInfo -or $uri.AbsolutePath -ne '/' -or
        $uri.Query -or $uri.Fragment -or $uri.Host -like '*production*') {
        throw "$Nombre debe ser un origen HTTPS valido, sin credenciales, ruta, consulta ni fragmento, y no puede ser de produccion."
    }
    return $uri
}

$directorio = Get-Item -LiteralPath $DirectorioTrabajo
if (-not ($directorio -is [IO.DirectoryInfo])) {
    throw 'DirectorioTrabajo debe ser un directorio.'
}
$raiz = git -C $directorio.FullName rev-parse --show-toplevel
if ($LASTEXITCODE -ne 0 -or [IO.Path]::GetFullPath($raiz).TrimEnd('\') -ne $directorio.FullName.TrimEnd('\')) {
    throw 'DirectorioTrabajo debe ser la raiz del arbol de trabajo aislado.'
}
$gitDir = git -C $directorio.FullName rev-parse --path-format=absolute --git-dir
if ($LASTEXITCODE -ne 0 -or -not $gitDir) { throw 'No se pudo determinar git-dir.' }
$gitCommonDir = git -C $directorio.FullName rev-parse --path-format=absolute --git-common-dir
if ($LASTEXITCODE -ne 0 -or -not $gitCommonDir) { throw 'No se pudo determinar git-common-dir.' }
$gitDir = (Resolve-Path -LiteralPath $gitDir).ProviderPath.TrimEnd('\')
$gitCommonDir = (Resolve-Path -LiteralPath $gitCommonDir).ProviderPath.TrimEnd('\')
if ($gitDir -eq $gitCommonDir) {
    throw 'DirectorioTrabajo no puede ser el checkout principal: se requiere un worktree vinculado.'
}
$superproyecto = git -C $directorio.FullName rev-parse --show-superproject-working-tree
if ($LASTEXITCODE -ne 0 -or $superproyecto) {
    throw 'DirectorioTrabajo no puede pertenecer a un superproyecto.'
}

if ($PermitirArbolSucioEnPrueba -and -not $OmitirGradle) {
    throw 'PermitirArbolSucioEnPrueba requiere OmitirGradle.'
}
if ($PermitirOrigenSinteticoEnPrueba -and -not $OmitirGradle) {
    throw 'PermitirOrigenSinteticoEnPrueba requiere OmitirGradle.'
}
$ORIGEN_QA_CANONICO = 'https://livestock-manager-support-api-qa.livestock-desktop.workers.dev'
$uriQa = Convertir-OrigenHttps $OrigenQa 'OrigenQa'
$origen = $uriQa.GetLeftPart([UriPartial]::Authority)
if ($origen -cne $ORIGEN_QA_CANONICO -and
    -not ($OmitirGradle -and $PermitirOrigenSinteticoEnPrueba -and $uriQa.Host -like '*.example.test')) {
    throw 'OrigenQa debe coincidir con el origen canonico de QA; solo las pruebas locales autorizadas admiten un origen .example.test.'
}

if (-not $OmitirGradle -or $PermitirOrigenSinteticoEnPrueba -or $PSBoundParameters.ContainsKey('RutaActaAccess')) {
    $rutaActa = if ([IO.Path]::IsPathRooted($RutaActaAccess)) { $RutaActaAccess } else {
        Join-Path $directorio.FullName $RutaActaAccess
    }
    if (-not (Test-Path -LiteralPath $rutaActa -PathType Leaf)) {
        throw 'No se encontro el acta de Access.'
    }
    $jsonActa = Get-Content -LiteralPath $rutaActa -Raw -Encoding UTF8
    if (-not $jsonActa -or -not $jsonActa.TrimStart().StartsWith('{')) {
        throw 'El acta de Access debe ser un objeto JSON.'
    }
    try {
        $acta = ConvertFrom-Json -InputObject $jsonActa -ErrorAction Stop
    } catch {
        throw 'El acta de Access no es un JSON valido.'
    }
    if ($acta.accessAppId -isnot [string] -or [string]::IsNullOrWhiteSpace($acta.accessAppId) -or
        $acta.origenAccessAprobado -isnot [string]) {
        throw 'El acta de Access debe incluir accessAppId y origenAccessAprobado no vacios.'
    }
    $uriAccess = Convertir-OrigenHttps $acta.origenAccessAprobado 'origenAccessAprobado del acta'
    if ($origen -cne $uriAccess.GetLeftPart([UriPartial]::Authority)) {
        throw 'OrigenQa no coincide con origenAccessAprobado del acta de Access.'
    }
}

$shaActual = git -C $directorio.FullName rev-parse HEAD
if ($LASTEXITCODE -ne 0 -or $shaActual -ne $ShaMaestro) {
    throw 'ShaMaestro no coincide con HEAD en DirectorioTrabajo.'
}
if (-not $PermitirArbolSucioEnPrueba) {
    $estado = git -C $directorio.FullName status --porcelain --untracked-files=all
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo verificar el estado del arbol de trabajo.' }
    if ($estado) { throw 'El arbol de trabajo no esta limpio: contiene cambios o archivos sin seguimiento.' }
}

$patronHtml = '(?i)<html(?=[\s>])[^>]*>'
$patronMarca = '(?i)\sdata-soporte-entorno(?=[\s=>])'
$patronMarcaOAuth = '(?i)\sdata-soporte-transporte(?=[\s=>])'
$patronTransporte = '(?m)^([\t ]*)<script src="js/services/support-transporte\.js(?:\?[^"\r\n]*)?"></script>(?=[\t ]*\r?$)'
$etiquetaConfig = '<script src="js/soporte-qa-config.js"></script>'
$contenidoConfig = "window.SUPPORT_API_BASE = '$origen';"

function Confirmar-AssetsQa([string] $DirectorioAssets) {
    $html = [IO.File]::ReadAllText((Join-Path $DirectorioAssets 'index.html'))
    $etiquetasHtml = [regex]::Matches($html, $patronHtml)
    $transportes = [regex]::Matches($html, $patronTransporte)
    $cargasConfig = [regex]::Matches($html, [regex]::Escape($etiquetaConfig))
    if ($etiquetasHtml.Count -ne 1 -or $transportes.Count -ne 1 -or $cargasConfig.Count -ne 1 -or
        [regex]::Matches($etiquetasHtml[0].Value, $patronMarca).Count -ne 1 -or
        $etiquetasHtml[0].Value -cnotmatch '\sdata-soporte-entorno="qa"(?=[\s>])' -or
        [regex]::Matches($etiquetasHtml[0].Value, $patronMarcaOAuth).Count -ne 1 -or
        $etiquetasHtml[0].Value -cnotmatch '\sdata-soporte-transporte="oauth-nativo"(?=[\s>])' -or
        $cargasConfig[0].Index -ge $transportes[0].Index -or
        $html.Substring(($cargasConfig[0].Index + $etiquetaConfig.Length),
            ($transportes[0].Index - $cargasConfig[0].Index - $etiquetaConfig.Length)) -notmatch '\A[\t ]*\r?\n\z') {
        throw "Falta la marca QA o la carga de configuracion antes del transporte en $DirectorioAssets."
    }
    $config = [IO.File]::ReadAllText((Join-Path $DirectorioAssets 'js/soporte-qa-config.js'))
    if ($config -cne $contenidoConfig) {
        throw "El contenido de soporte-qa-config.js en $DirectorioAssets no coincide con el origen QA."
    }
    Write-Host "Assets QA verificados: $DirectorioAssets ($origen)"
}

$www = Join-Path $directorio.FullName 'www'
$assetsAndroid = Join-Path $directorio.FullName 'android/app/src/main/assets/public'

Push-Location -LiteralPath $directorio.FullName
try {
    # El build web es aditivo: regenerar ambas salidas desde cero.
    foreach ($salida in @($www, $assetsAndroid)) {
        if (Test-Path -LiteralPath $salida) {
            Remove-Item -LiteralPath $salida -Recurse -Force
        }
    }
    npm.cmd run build:free
    if ($LASTEXITCODE -ne 0) { throw 'Fallo npm run build:free.' }

    $index = Join-Path $www 'index.html'
    $html = [IO.File]::ReadAllText($index)
    $etiquetasHtml = [regex]::Matches($html, $patronHtml)
    $transportes = [regex]::Matches($html, $patronTransporte)
    if ($etiquetasHtml.Count -ne 1 -or $transportes.Count -ne 1 -or
        $etiquetasHtml[0].Value -match $patronMarca -or
        $etiquetasHtml[0].Value -match $patronMarcaOAuth -or $html.Contains('js/soporte-qa-config.js')) {
        throw 'El index generado no tiene la estructura esperada para inyectar la configuracion QA.'
    }

    $salto = if ($html.Contains("`r`n")) { "`r`n" } else { "`n" }
    $transporte = $transportes[0]
    $html = $html.Insert($transporte.Index, $transporte.Groups[1].Value + $etiquetaConfig + $salto)
    $html = $html.Insert(($etiquetasHtml[0].Index + '<html'.Length), ' data-soporte-entorno="qa" data-soporte-transporte="oauth-nativo"')
    [IO.File]::WriteAllText((Join-Path $www 'js/soporte-qa-config.js'), $contenidoConfig)
    [IO.File]::WriteAllText($index, $html)
    Confirmar-AssetsQa $www

    npx.cmd cap sync android
    if ($LASTEXITCODE -ne 0) { throw 'Fallo npx cap sync android.' }
    Confirmar-AssetsQa $assetsAndroid

    if (-not $OmitirGradle) {
        Push-Location android
        try {
            .\gradlew.bat :app:assembleDebug -PsoporteQa
            if ($LASTEXITCODE -ne 0) { throw 'No se genero el APK de QA.' }
        } finally {
            try {
                .\gradlew.bat --stop
                $codigoDetencion = $LASTEXITCODE
            } finally {
                Pop-Location
            }
        }
        if ($codigoDetencion -ne 0) { throw 'No se pudo detener Gradle.' }
    }
} finally {
    if (-not $OmitirGradle) {
        # El APK ya contiene los assets QA: no dejarlos donde los recoja un build normal.
        foreach ($salida in @($www, $assetsAndroid)) {
            if (Test-Path -LiteralPath $salida) { Remove-Item -LiteralPath $salida -Recurse -Force }
        }
        Write-Host 'Assets QA retirados del arbol. Para la app normal: npm run build:free y npx cap sync android.'
    }
    Pop-Location
}
