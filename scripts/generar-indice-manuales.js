#!/usr/bin/env node
/**
 * Genera manual/search-index.json a partir de los archivos HTML existentes en manual/.
 * Fuente única de verdad: no duplica contenido manualmente; extrae títulos,
 * secciones con ancla y texto plano para el buscador de ManualesView.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MANUAL_DIR = path.join(ROOT, 'manual');
const OUT_FILE = path.join(MANUAL_DIR, 'search-index.json');

const ENTITY_MAP = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&aacute;': 'á', '&eacute;': 'é', '&iacute;': 'í', '&oacute;': 'ó', '&uacute;': 'ú',
  '&Aacute;': 'Á', '&Eacute;': 'É', '&Iacute;': 'Í', '&Oacute;': 'Ó', '&Uacute;': 'Ú',
  '&ntilde;': 'ñ', '&Ntilde;': 'Ñ',
  '&uuml;': 'ü', '&Uuml;': 'Ü',
  '&mdash;': '—', '&ndash;': '–', '&middot;': '·', '&rarr;': '→', '&larr;': '←',
  '&euro;': '€', '&deg;': '°', '&le;': '≤', '&ge;': '≥', '&iquest;': '¿', '&iexcl;': '¡',
};

function decodeEntities(str) {
  return String(str || '')
    .replace(/&[a-zA-Z0-9#]+;/g, (m) => {
      if (ENTITY_MAP[m]) return ENTITY_MAP[m];
      const num = m.match(/^&#(\d+);$/);
      if (num) return String.fromCharCode(Number(num[1]));
      const hex = m.match(/^&#x([0-9a-fA-F]+);$/);
      if (hex) return String.fromCharCode(parseInt(hex[1], 16));
      return m;
    });
}

function removeTagBlocks(html, tagName) {
  const input = String(html || '');
  const lower = input.toLowerCase();
  const openToken = '<' + tagName;
  const closeToken = '</' + tagName;
  let out = '';
  let pos = 0;
  while (pos < input.length) {
    const start = lower.indexOf(openToken, pos);
    if (start === -1) {
      out += input.slice(pos);
      break;
    }
    const afterOpen = lower[start + openToken.length];
    if (afterOpen && !/[\s>/]/.test(afterOpen)) {
      out += input.slice(pos, start + openToken.length);
      pos = start + openToken.length;
      continue;
    }
    out += input.slice(pos, start);
    const closeStart = lower.indexOf(closeToken, start + openToken.length);
    if (closeStart === -1) break;
    const closeEnd = lower.indexOf('>', closeStart + closeToken.length);
    pos = closeEnd === -1 ? input.length : closeEnd + 1;
  }
  return out;
}

function stripAllTags(html) {
  let out = '';
  let inTag = false;
  for (let i = 0; i < html.length; i++) {
    const ch = html[i];
    if (ch === '<') {
      inTag = true;
      out += ' ';
    } else if (ch === '>') {
      inTag = false;
    } else if (!inTag) {
      out += ch;
    }
  }
  return out;
}

function stripTags(html) {
  let cleaned = removeTagBlocks(html, 'script');
  cleaned = removeTagBlocks(cleaned, 'style');
  cleaned = removeTagBlocks(cleaned, 'svg');
  return decodeEntities(stripAllTags(cleaned)).replace(/\s+/g, ' ').trim();
}

function extractSections(html) {
  let cleaned = removeTagBlocks(html, 'script');
  cleaned = removeTagBlocks(cleaned, 'style');

  const sections = [];
  const sectionRegex = /<section\b([^>]*)>([\s\S]*?)<\/section>/gi;
  let match;
  while ((match = sectionRegex.exec(cleaned)) !== null) {
    const attrs = match[1] || '';
    const inner = match[2] || '';
    const idMatch = attrs.match(/\bid="([^"]+)"/i);
    const headingMatch = inner.match(/<h[23]\b([^>]*)>([\s\S]*?)<\/h[23]>/i);
    const headingIdMatch = headingMatch && headingMatch[1] ? headingMatch[1].match(/\bid="([^"]+)"/i) : null;
    const id = (idMatch && idMatch[1]) || (headingIdMatch && headingIdMatch[1]) || '';
    const heading = headingMatch ? stripTags(headingMatch[2]) : '';
    const text = stripTags(inner).slice(0, 1800);
    if (heading || text) {
      sections.push({ id, heading, text });
    }
  }

  if (sections.length === 0) {
    const bodyMatch = cleaned.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    const text = stripTags(bodyMatch ? bodyMatch[1] : cleaned).slice(0, 2000);
    if (text) sections.push({ id: '', heading: '', text });
  }
  return sections;
}

function buildIndex() {
  const files = fs.readdirSync(MANUAL_DIR)
    .filter((f) => f.endsWith('.html') && !f.startsWith('auditoria-'))
    .sort();

  const docs = [];
  for (const file of files) {
    const fullPath = path.join(MANUAL_DIR, file);
    const html = fs.readFileSync(fullPath, 'utf8');
    const titleMatch = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const titulo = titleMatch ? stripTags(titleMatch[1]) : file.replace(/\.html$/i, '');
    const secciones = extractSections(html);
    docs.push({
      archivo: 'manual/' + file,
      titulo,
      secciones,
    });
  }

  const payload = {
    version: 1,
    generadoDesde: 'manual/*.html',
    totalDocumentos: docs.length,
    documentos: docs,
  };

  fs.writeFileSync(OUT_FILE, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`Índice generado: ${OUT_FILE} (${docs.length} documentos)`);
}

if (require.main === module) {
  buildIndex();
}

module.exports = { buildIndex, stripTags, decodeEntities, extractSections };
