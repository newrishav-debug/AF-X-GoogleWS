/**
 * Agentforce Agent API Module
 * Handles communication with Salesforce Agentforce using the Agent API
 * 
 * Reference: https://developer.salesforce.com/docs/ai/agentforce/guide/agent-api-get-started.html
 */

// ============================================================================
// CONFIGURATION
// ============================================================================

// Agent API base URL (different from My Domain URL)
const AGENT_API_BASE_URL = 'https://api.salesforce.com/einstein';

// ----------------------------------------------------------------------------
// Rendering configuration
// ----------------------------------------------------------------------------
// Controls how any agent response is normalized/formatted. Defaults are generic
// but reproduce the original Sales look (won = green, lost = red, in-progress =
// amber). Override at runtime by storing a JSON object in the script property
// "RENDER_CONFIG" (partial overrides are merged over these defaults).
const DEFAULT_RENDER_CONFIG = {
  maxTableColumns: 6,
  maxTableRows: 10,
  // Empty = auto-detect section headings from the summary's own structure.
  sectionHeaders: [],
  // Keyword buckets used to color status/stage/state fields. Matching is
  // case-insensitive substring. Unmatched values get no color.
  statusKeywords: {
    positive: ['closed won', 'won', 'approved', 'complete', 'completed', 'active', 'success', 'successful', 'paid', 'resolved', 'closed'],
    negative: ['closed lost', 'lost', 'rejected', 'cancelled', 'canceled', 'failed', 'overdue', 'escalated', 'blocked', 'expired'],
    neutral: ['proposal', 'negotiation', 'discovery', 'qualification', 'open', 'pending', 'in progress', 'in review', 'new', 'working', 'on hold']
  },
  statusColors: {
    positive: '#34a853',
    negative: '#ea4335',
    neutral: '#fbbc04',
    none: '#202124'
  }
};

/**
 * Returns the effective render config (defaults merged with any script-property override).
 */
function getRenderConfig() {
  var cfg = DEFAULT_RENDER_CONFIG;
  try {
    var raw = PropertiesService.getScriptProperties().getProperty('RENDER_CONFIG');
    if (raw) {
      var override = JSON.parse(raw);
      cfg = {
        maxTableColumns: override.maxTableColumns || DEFAULT_RENDER_CONFIG.maxTableColumns,
        maxTableRows: override.maxTableRows || DEFAULT_RENDER_CONFIG.maxTableRows,
        sectionHeaders: override.sectionHeaders || DEFAULT_RENDER_CONFIG.sectionHeaders,
        statusKeywords: override.statusKeywords || DEFAULT_RENDER_CONFIG.statusKeywords,
        statusColors: override.statusColors || DEFAULT_RENDER_CONFIG.statusColors
      };
    }
  } catch (e) {
    Logger.log('Invalid RENDER_CONFIG override, using defaults: ' + e);
  }
  return cfg;
}

/**
 * Gets the configured My Domain URL
 */
function getMyDomainUrl() {
  return PropertiesService.getScriptProperties().getProperty('SF_MY_DOMAIN_URL') || '';
}

/**
 * Gets the configured Agent ID
 */
function getAgentId() {
  return PropertiesService.getScriptProperties().getProperty('SF_AGENT_ID') || '';
}

/**
 * Gets the current configuration for the Config dialog
 */
function getAgentConfig() {
  const scriptProps = PropertiesService.getScriptProperties();
  return {
    clientId: scriptProps.getProperty('SF_CLIENT_ID') || '',
    clientSecret: scriptProps.getProperty('SF_CLIENT_SECRET') ? '••••••••' : '',
    myDomainUrl: scriptProps.getProperty('SF_MY_DOMAIN_URL') || '',
    agentId: scriptProps.getProperty('SF_AGENT_ID') || ''
  };
}

/**
 * Saves Agent API configuration (called from Config dialog)
 */
function saveAgentConfig(config) {
  try {
    const scriptProperties = PropertiesService.getScriptProperties();
    
    if (config.clientId) scriptProperties.setProperty('SF_CLIENT_ID', config.clientId);
    if (config.clientSecret) scriptProperties.setProperty('SF_CLIENT_SECRET', config.clientSecret);
    if (config.myDomainUrl) {
      let url = config.myDomainUrl.trim();
      if (url.endsWith('/')) url = url.slice(0, -1);
      scriptProperties.setProperty('SF_MY_DOMAIN_URL', url);
    }
    if (config.agentId) scriptProperties.setProperty('SF_AGENT_ID', config.agentId);
    
    return { success: true, message: 'Configuration saved successfully!' };
  } catch (error) {
    return { success: false, message: 'Error: ' + error.toString() };
  }
}

// ============================================================================
// CORE API FUNCTIONS
// ============================================================================

/**
 * Gets an access token using Client Credentials flow
 */
function getAgentApiAccessToken() {
  Logger.log('=== ACCESS TOKEN GENERATION ===');
  
  const scriptProps = PropertiesService.getScriptProperties();
  const clientId = scriptProps.getProperty('SF_CLIENT_ID');
  const clientSecret = scriptProps.getProperty('SF_CLIENT_SECRET');
  const myDomainUrl = getMyDomainUrl();
  
  Logger.log('Client ID: ' + (clientId ? 'SET (' + clientId.substring(0, 10) + '...)' : 'NOT SET'));
  Logger.log('Client Secret: ' + (clientSecret ? 'SET' : 'NOT SET'));
  Logger.log('My Domain URL: ' + myDomainUrl);
  
  if (!clientId || !clientSecret || !myDomainUrl) {
    Logger.log('ERROR: Missing credentials');
    throw new Error('Missing credentials. Please configure Client ID, Client Secret, and My Domain URL.');
  }
  
  Logger.log('Requesting token from: ' + myDomainUrl + '/services/oauth2/token');
  
  const response = UrlFetchApp.fetch(myDomainUrl + '/services/oauth2/token', {
    'method': 'post',
    'headers': { 'Content-Type': 'application/x-www-form-urlencoded' },
    'payload': 'grant_type=client_credentials&client_id=' + encodeURIComponent(clientId) + 
               '&client_secret=' + encodeURIComponent(clientSecret),
    'muteHttpExceptions': true
  });
  
  const responseCode = response.getResponseCode();
  const responseText = response.getContentText();
  
  Logger.log('Response Code: ' + responseCode);
  
  if (responseCode === 200) {
    const tokenData = JSON.parse(responseText);
    const accessToken = tokenData.access_token;
    Logger.log('SUCCESS: Access token received');
    Logger.log('Token preview: ' + accessToken.substring(0, 20) + '...');
    Logger.log('Token type: ' + (tokenData.token_type || 'N/A'));
    Logger.log('Instance URL: ' + (tokenData.instance_url || 'N/A'));
    Logger.log('==============================');
    return accessToken;
  } else {
    Logger.log('FAILED: ' + responseText);
    Logger.log('==============================');
    throw new Error('Failed to get access token: ' + responseText);
  }
}

/**
 * Starts a new Agent API session
 */
function startAgentSession(accessToken) {
  Logger.log('=== SESSION CREATION ===');
  
  const myDomainUrl = getMyDomainUrl();
  const agentId = getAgentId();
  
  Logger.log('My Domain URL: ' + myDomainUrl);
  Logger.log('Agent ID: ' + agentId);
  
  if (!agentId) {
    Logger.log('ERROR: Agent ID not configured');
    throw new Error('Agent ID not configured.');
  }
  
  const sessionEndpoint = AGENT_API_BASE_URL + '/ai-agent/v1/agents/' + agentId + '/sessions';
  Logger.log('Session endpoint: ' + sessionEndpoint);
  
  const externalSessionKey = Utilities.getUuid();
  const requestPayload = {
    'externalSessionKey': externalSessionKey,
    'instanceConfig': { 'endpoint': myDomainUrl },
    'streamingCapabilities': { 'chunkTypes': ['Text'] },
    'bypassUser': true
  };
  
  Logger.log('External Session Key: ' + externalSessionKey);
  Logger.log('Request payload: ' + JSON.stringify(requestPayload));
  
  const response = UrlFetchApp.fetch(sessionEndpoint, {
    'method': 'post',
    'headers': {
      'Authorization': 'Bearer ' + accessToken,
      'Content-Type': 'application/json'
    },
    'payload': JSON.stringify(requestPayload),
    'muteHttpExceptions': true
  });
  
  const responseCode = response.getResponseCode();
  const responseText = response.getContentText();
  const responseHeaders = response.getAllHeaders();
  
  Logger.log('Response Code: ' + responseCode);
  Logger.log('Response Headers: ' + JSON.stringify(responseHeaders));
  Logger.log('Response Body: ' + responseText);
  
  if (responseCode === 200 || responseCode === 201) {
    const sessionData = JSON.parse(responseText);
    Logger.log('SUCCESS: Session created');
    Logger.log('Session ID: ' + sessionData.sessionId);
    Logger.log('===========================');
    return sessionData;
  } else {
    Logger.log('FAILED: Session creation failed');
    Logger.log('Failed URL: ' + sessionEndpoint);
    Logger.log('HTTP Status: ' + responseCode);
    
    // Parse error for more details
    try {
      const errorData = JSON.parse(responseText);
      if (errorData.message) Logger.log('Error message: ' + errorData.message);
      if (errorData.errorCode) Logger.log('Error code: ' + errorData.errorCode);
      if (errorData.error) Logger.log('Error: ' + errorData.error);
      if (errorData.errors) Logger.log('Errors: ' + JSON.stringify(errorData.errors));
    } catch(e) {}
    
    Logger.log('Full response: ' + responseText);
    Logger.log('===========================');
    
    throw new Error('Failed to start session (HTTP ' + responseCode + '): ' + responseText);
  }
}

/**
 * Sends a message to the agent (synchronous)
 */
function sendAgentMessage(accessToken, sessionId, message, sequenceId) {
  const response = UrlFetchApp.fetch(AGENT_API_BASE_URL + '/ai-agent/v1/sessions/' + sessionId + '/messages', {
    'method': 'post',
    'headers': {
      'Authorization': 'Bearer ' + accessToken,
      'Content-Type': 'application/json'
    },
    'payload': JSON.stringify({
      'message': { 'sequenceId': sequenceId, 'type': 'Text', 'text': message }
    }),
    'muteHttpExceptions': true
  });
  
  if (response.getResponseCode() === 200 || response.getResponseCode() === 201) {
    return JSON.parse(response.getContentText());
  } else {
    throw new Error('Failed to send message: ' + response.getContentText());
  }
}

/**
 * Ends an agent session
 */
function endAgentSession(accessToken, sessionId) {
  const response = UrlFetchApp.fetch(AGENT_API_BASE_URL + '/ai-agent/v1/sessions/' + sessionId, {
    'method': 'delete',
    'headers': { 'Authorization': 'Bearer ' + accessToken },
    'muteHttpExceptions': true
  });
  return response.getResponseCode() === 200 || response.getResponseCode() === 204;
}

/**
 * Extracts the intro message text from Agent API response
 */
function extractAgentResponseText(response) {
  if (!response) return null;
  
  if (response.messages && Array.isArray(response.messages)) {
    for (const msg of response.messages) {
      if (msg.type === 'Inform' || msg.type === 'Text') {
        if (msg.message) return msg.message;
        if (msg.text) return msg.text;
      }
      if (msg.message?.text) return msg.message.text;
    }
  }
  
  return response.text || response.message || response.response || null;
}

/**
 * Fallback formatter for unknown action output types.
 * Converts value object fields to readable key-value lines.
 * @param {Object} value - The value object from messages[].result[].value
 * @param {string} actionType - Optional action type for context
 * @returns {string} Formatted text or empty string
 */
function formatUnknownValue(value, actionType) {
  if (!value || typeof value !== 'object') return '';
  
  const lines = [];
  const keys = Object.keys(value);
  
  // Skip if empty or only has null/undefined values
  var hasContent = false;
  
  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    var val = value[key];
    
    // Skip null, undefined, empty strings, and empty arrays
    if (val === null || val === undefined || val === '') continue;
    if (Array.isArray(val) && val.length === 0) continue;
    
    hasContent = true;
    
    // Format the value based on its type
    var displayVal;
    if (typeof val === 'object') {
      // For objects/arrays, try to make them readable
      if (Array.isArray(val)) {
        displayVal = val.length + ' item(s)';
      } else if (val.value !== undefined) {
        // Handle nested {value, displayValue} format
        displayVal = val.displayValue || val.value;
      } else {
        // Try to stringify, but keep it short
        try {
          var json = JSON.stringify(val);
          displayVal = json.length > 100 ? json.substring(0, 100) + '...' : json;
        } catch (e) {
          displayVal = '[object]';
        }
      }
    } else {
      displayVal = String(val);
    }
    
    // Make key more readable (camelCase -> Title Case)
    var readableKey = key.replace(/([A-Z])/g, ' $1').replace(/^./, function(s) { return s.toUpperCase(); });
    lines.push(readableKey + ': ' + displayVal);
  }
  
  if (!hasContent || lines.length === 0) return '';
  return lines.join('\n');
}

/**
 * Extracts the value from a field that may be nested {value, displayValue} or flat.
 * @param {Object} data - The record's data object
 * @param {string} fieldName - Field name to extract
 * @param {boolean} preferDisplay - If true, prefer displayValue over value
 * @returns {string|null}
 */
function getFieldValue(data, fieldName, preferDisplay) {
  if (!data || !fieldName) return null;
  var field = data[fieldName];
  if (field === null || field === undefined) return null;
  
  // Nested format: {value: "...", displayValue: "..."}
  if (typeof field === 'object' && field !== null) {
    if (preferDisplay && field.displayValue) return field.displayValue;
    return field.value || field.displayValue || null;
  }
  
  // Flat format: direct value
  return String(field);
}

/**
 * Converts simple HTML to plain text (strips tags, decodes entities).
 */
function htmlToPlainText(html) {
  if (!html || typeof html !== 'string') return '';
  var text = html
    .replace(/<p\s*[^>]*>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\*\*/g, '')  // *bold* markers from markdown-like
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text;
}

/**
 * Builds a plain-text rendering of a normalized model ({ intro, blocks }).
 * Used as the conversational fallback string (e.g. when a client can't render
 * blocks, or for logging). Derived from the same block model the UI renders.
 * @param {{intro: string, blocks: Array}} model
 * @returns {string}
 */
function blocksToPlainText(model) {
  if (!model) return 'No response text received.';
  const parts = [];
  if (model.intro) parts.push(model.intro);

  const blocks = model.blocks || [];
  for (var i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    switch (block.type) {
      case 'text':
        if (block.text) parts.push(block.text);
        break;
      case 'list':
        if (block.items && block.items.length) {
          parts.push(block.items.map(function(it) { return '\u2022 ' + it; }).join('\n'));
        }
        break;
      case 'sections':
        (block.sections || []).forEach(function(s) {
          const seg = [s.title, s.content].filter(Boolean).join('\n');
          if (seg) parts.push(seg);
        });
        break;
      case 'card':
        if (block.fields && block.fields.length) {
          parts.push(block.fields.map(function(f) { return f.label + ': ' + f.value; }).join('\n'));
        }
        break;
      case 'table':
        (block.rows || []).forEach(function(row) {
          const line = (block.columns || []).map(function(col) { return row[col.key]; }).filter(Boolean).join('  |  ');
          if (line) parts.push('\u2022 ' + line);
        });
        break;
      default:
        break;
    }
  }

  const out = parts.join('\n\n').trim();
  return out || 'No response text received.';
}

// ============================================================================
// RESPONSE NORMALIZATION ("normalize once, render many")
// ============================================================================
// buildContentBlocks() converts ANY Agent API response into an ordered list of
// neutral, typed content blocks. Both the chat sidebar and the slide renderer
// consume this same model so formatting is consistent and response-agnostic.
//
// Block shapes:
//   { type:'text',     text }
//   { type:'table',    title, objectType, columns:[{key,label,kind}],
//                      rows:[{key:value}], rowSentiments:[{key:sentiment}], totalCount }
//   { type:'card',     title, fields:[{label,value,kind,sentiment}] }
//   { type:'sections', title, sections:[{title,content}] }
//   { type:'list',     title, items:[] }

/**
 * Normalizes a raw Agent API response into { intro, blocks }.
 * @param {Object} response - Raw Agent API response
 * @returns {{intro: string, blocks: Array}}
 */
function buildContentBlocks(response) {
  const intro = extractAgentResponseText(response) || '';
  const blocks = [];

  if (response) {
    const values = collectActionValues(response);
    for (var i = 0; i < values.length; i++) {
      const block = valueToBlock(values[i].value, values[i].type);
      if (block) blocks.push(block);
    }
  }

  // Nothing structured and no intro? Surface any raw top-level text so the
  // message is never empty.
  if (blocks.length === 0 && !intro) {
    const raw = (response && (response.text || response.message || response.response)) || '';
    if (raw) blocks.push({ type: 'text', text: String(raw) });
  }

  return { intro: intro, blocks: blocks };
}

/**
 * Collects action-output values from both messages[].result[] and top-level data[].
 * @returns {Array<{type:string, value:*}>}
 */
function collectActionValues(response) {
  const out = [];

  if (response.messages && Array.isArray(response.messages)) {
    for (var m = 0; m < response.messages.length; m++) {
      const resultArr = response.messages[m] && response.messages[m].result;
      if (!Array.isArray(resultArr)) continue;
      for (var r = 0; r < resultArr.length; r++) {
        const item = resultArr[r];
        if (item && item.value !== undefined && item.value !== null) {
          out.push({ type: item.type || '', value: item.value });
        }
      }
    }
  }

  // Only fall back to top-level data[] when messages[] produced nothing, so a
  // response that echoes the same outputs in both places is not duplicated.
  if (out.length === 0 && response.data && Array.isArray(response.data)) {
    for (var d = 0; d < response.data.length; d++) {
      const item = response.data[d];
      if (item && item.value !== undefined && item.value !== null) {
        out.push({ type: item.type || '', value: item.value });
      }
    }
  }

  return out;
}

/**
 * Maps a single action-output value to a content block using generic heuristics.
 */
function valueToBlock(value, actionType) {
  if (value === null || value === undefined) return null;

  // 1. recordSummary (HTML or text) -> sections (or plain text)
  if (value.recordSummary && typeof value.recordSummary === 'string') {
    const sections = htmlToSections(value.recordSummary);
    if (sections.length > 1 || (sections.length === 1 && sections[0].title)) {
      return { type: 'sections', title: '', sections: sections };
    }
    const plain = htmlToPlainText(value.recordSummary);
    return plain ? { type: 'text', text: plain } : null;
  }

  // 2. result[] = array of record-like objects -> table (>=2) or card (1)
  if (Array.isArray(value.result) && value.result.length > 0 && isRecordArray(value.result)) {
    return recordsToBlock(value.result);
  }

  // 3. value itself is an array of scalars -> list
  if (Array.isArray(value)) {
    if (value.length > 0 && value.every(isScalar)) {
      return { type: 'list', title: '', items: value.map(String) };
    }
    return null;
  }

  // 4. plain object with usable scalar fields -> card
  if (typeof value === 'object') {
    const card = objectToCard(value);
    if (card && card.fields.length > 0) return card;
  }

  // 5. fallback -> text
  const fallback = formatUnknownValue(value, actionType);
  return fallback ? { type: 'text', text: fallback } : null;
}

/**
 * True when every element looks like a Salesforce record ({ data: {...} }).
 */
function isRecordArray(arr) {
  for (var i = 0; i < arr.length; i++) {
    const el = arr[i];
    if (!el || typeof el !== 'object' || !el.data || typeof el.data !== 'object') return false;
  }
  return true;
}

function isScalar(v) {
  return v === null || (typeof v !== 'object');
}

/**
 * Converts an array of record objects into a table block (>=2 records) or a
 * card block (exactly 1 record). Field discovery, ordering, column limiting and
 * status sentiment are all generic (no object-type hardcoding).
 */
function recordsToBlock(recordArr) {
  const cfg = getRenderConfig();
  const records = [];
  const fieldOrder = [];
  const seen = {};
  var objectType = 'Records';

  for (var i = 0; i < recordArr.length; i++) {
    const rec = recordArr[i];
    const data = rec.data;
    if (rec.sObjectInfo && rec.sObjectInfo.label) objectType = rec.sObjectInfo.label;

    const norm = {};
    const keys = Object.keys(data);
    for (var k = 0; k < keys.length; k++) {
      const key = keys[k];
      if (key === 'Id') continue;
      const v = getFieldValue(data, key, key.indexOf('Date') !== -1);
      if (v === null || v === '') continue;
      norm[key] = v;
      if (!seen[key]) { seen[key] = true; fieldOrder.push(key); }
    }
    if (!norm.Name && rec.title) {
      norm.Name = rec.title;
      if (!seen.Name) { seen.Name = true; fieldOrder.unshift('Name'); }
    }
    records.push(norm);
  }

  // Order: name-like fields first, otherwise keep discovery order (stable).
  fieldOrder.sort(function(a, b) {
    return (/name/i.test(a) ? 0 : 1) - (/name/i.test(b) ? 0 : 1);
  });

  // Single record -> card
  if (records.length === 1) {
    const rec = records[0];
    const fields = fieldOrder.map(function(key) {
      const val = rec[key] || '';
      const kind = classifyValueKind(key, val);
      const f = { label: humanizeFieldName(key), value: val, kind: kind };
      if (kind === 'status') f.sentiment = statusSentiment(val);
      return f;
    });
    return { type: 'card', title: objectType, fields: fields };
  }

  // Multiple records -> table (limit columns for readability)
  var cols = fieldOrder;
  if (cols.length > cfg.maxTableColumns) cols = cols.slice(0, cfg.maxTableColumns);

  const columns = cols.map(function(key) {
    return { key: key, label: humanizeFieldName(key), kind: classifyValueKind(key, sampleValue(records, key)) };
  });

  const rows = [];
  const rowSentiments = [];
  for (var rIdx = 0; rIdx < records.length; rIdx++) {
    const row = {};
    const sent = {};
    for (var c = 0; c < cols.length; c++) {
      const key = cols[c];
      const val = records[rIdx][key] || '';
      row[key] = val;
      if (isStatusField(key)) sent[key] = statusSentiment(val);
    }
    rows.push(row);
    rowSentiments.push(sent);
  }

  return {
    type: 'table',
    title: '',
    objectType: objectType,
    columns: columns,
    rows: rows,
    rowSentiments: rowSentiments,
    totalCount: records.length
  };
}

/**
 * Converts a plain object of scalar (or {value,displayValue}) fields into a card.
 */
function objectToCard(value) {
  const fields = [];
  const keys = Object.keys(value);
  for (var i = 0; i < keys.length; i++) {
    const key = keys[i];
    var val = value[key];
    if (val === null || val === undefined || val === '') continue;
    if (Array.isArray(val) && val.length === 0) continue;

    var display;
    if (typeof val === 'object') {
      if (val.value !== undefined || val.displayValue !== undefined) {
        display = val.displayValue || val.value;
      } else {
        continue; // skip complex nested structures for a card
      }
    } else {
      display = val;
    }

    const strVal = String(display);
    const kind = classifyValueKind(key, strVal);
    const f = { label: humanizeFieldName(key), value: strVal, kind: kind };
    if (kind === 'status') f.sentiment = statusSentiment(strVal);
    fields.push(f);
  }
  return { type: 'card', title: '', fields: fields };
}

function sampleValue(records, key) {
  for (var i = 0; i < records.length; i++) {
    if (records[i][key]) return records[i][key];
  }
  return '';
}

/**
 * Parses a summary (HTML or plain text) into titled sections using its own
 * structure (headings / bold / trailing-colon lines) rather than a fixed
 * vocabulary. Custom section headers can be supplied via RENDER_CONFIG.
 */
function htmlToSections(html) {
  if (!html || typeof html !== 'string') return [];

  var text;
  if (/<[a-z][\s\S]*>/i.test(html)) {
    // Mark headings and bold runs so we can treat them as section titles.
    var marked = html
      .replace(/<h[1-6][^>]*>/gi, '\n@@HEAD@@')
      .replace(/<\/h[1-6]>/gi, '@@ENDHEAD@@\n')
      .replace(/<strong[^>]*>/gi, '\n@@HEAD@@')
      .replace(/<\/strong>/gi, '@@ENDHEAD@@\n')
      .replace(/<b[^>]*>/gi, '\n@@HEAD@@')
      .replace(/<\/b>/gi, '@@ENDHEAD@@\n');
    text = htmlToPlainText(marked);
  } else {
    text = html;
  }

  return textToSections(text);
}

/**
 * Splits marked/plain text into [{title, content}] sections.
 */
function textToSections(text) {
  if (!text) return [];
  const cfg = getRenderConfig();
  const customHeaders = cfg.sectionHeaders || [];
  const sections = [];
  var current = { title: '', content: '' };

  function flush() {
    if (current.title || current.content) sections.push(current);
  }

  const lines = String(text).split('\n');
  for (var i = 0; i < lines.length; i++) {
    var line = (lines[i] || '').trim();
    if (!line) continue;

    // Heading marked from HTML: @@HEAD@@Title@@ENDHEAD@@ optionalRest
    var markMatch = line.match(/@@HEAD@@([\s\S]*?)@@ENDHEAD@@([\s\S]*)$/);
    if (markMatch) {
      var title = markMatch[1].replace(/[:：]\s*$/, '').trim();
      var rest = (markMatch[2] || '').trim();
      if (title) {
        flush();
        current = { title: title, content: rest };
        continue;
      }
      line = (markMatch[1] + ' ' + rest).trim();
    }
    line = line.replace(/@@HEAD@@/g, '').replace(/@@ENDHEAD@@/g, '').trim();
    if (!line) continue;

    // Custom configured header
    var matchedCustom = false;
    for (var h = 0; h < customHeaders.length; h++) {
      if (line.indexOf(customHeaders[h]) === 0) {
        flush();
        current = { title: customHeaders[h], content: line.substring(customHeaders[h].length).replace(/^[:：\-\s]+/, '').trim() };
        matchedCustom = true;
        break;
      }
    }
    if (matchedCustom) continue;

    // Short line ending in a colon -> treat as a heading
    if (line.length <= 60 && /[:：]$/.test(line)) {
      flush();
      current = { title: line.replace(/[:：]\s*$/, '').trim(), content: '' };
      continue;
    }

    current.content = current.content ? (current.content + '\n' + line) : line;
  }
  flush();
  return sections;
}

// ----------------------------------------------------------------------------
// Generic value classification / formatting helpers
// ----------------------------------------------------------------------------

/**
 * True for stage/status/state fields (candidates for sentiment coloring).
 */
function isStatusField(key) {
  const k = (key || '').toLowerCase();
  return k.indexOf('stage') !== -1 || k.indexOf('status') !== -1 || k === 'state';
}

/**
 * Classifies a value into a display kind: date/currency/number/boolean/email/url/status/text.
 */
function classifyValueKind(key, value) {
  const k = (key || '').toLowerCase();
  const v = value === null || value === undefined ? '' : String(value);

  if (isStatusField(key)) return 'status';
  if (typeof value === 'boolean' || /^(true|false)$/i.test(v)) return 'boolean';
  if (/@/.test(v) && (k.indexOf('email') !== -1 || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))) return 'email';
  if (/^https?:\/\//i.test(v)) return 'url';
  if (k.indexOf('date') !== -1 || k.indexOf('time') !== -1) return 'date';
  if (/(amount|revenue|price|cost|value|arr|mrr|total|balance)/.test(k) && /\d/.test(v)) return 'currency';
  if (/^-?\$?[\d,]+(\.\d+)?%?$/.test(v)) return 'number';
  return 'text';
}

/**
 * Returns 'positive' | 'negative' | 'neutral' | '' for a status-like value,
 * based on the configurable keyword buckets.
 */
function statusSentiment(value) {
  if (!value) return '';
  const v = String(value).toLowerCase();
  const buckets = getRenderConfig().statusKeywords || {};
  const order = ['positive', 'negative', 'neutral'];
  for (var b = 0; b < order.length; b++) {
    const words = buckets[order[b]] || [];
    for (var i = 0; i < words.length; i++) {
      if (words[i] && v.indexOf(String(words[i]).toLowerCase()) !== -1) return order[b];
    }
  }
  return '';
}

/**
 * Maps a sentiment to a hex color (used by the slide renderer).
 */
function sentimentColor(sentiment) {
  const colors = getRenderConfig().statusColors || DEFAULT_RENDER_CONFIG.statusColors;
  if (sentiment === 'positive') return colors.positive;
  if (sentiment === 'negative') return colors.negative;
  if (sentiment === 'neutral') return colors.neutral;
  return colors.none;
}

/**
 * Converts a Salesforce API field name into a human-readable label
 * (e.g. StageName -> Stage Name, Annual_Revenue__c -> Annual Revenue).
 */
function humanizeFieldName(fieldName) {
  if (!fieldName) return '';
  return String(fieldName)
    .replace(/__c$/i, '')
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .replace(/^./, function(s) { return s.toUpperCase(); })
    .trim();
}

/**
 * Main function - sends message to agent (called from Sidebar)
 */
function sendMessageToAgent(userMessage, sessionId) {
  try {
    Logger.log('Sending message: ' + userMessage);
    
    const accessToken = getAgentApiAccessToken();
    let currentSessionId = sessionId;
    let sequenceId = 1;
    
    if (!currentSessionId) {
      const sessionData = startAgentSession(accessToken);
      currentSessionId = sessionData.sessionId;
      Logger.log('New session: ' + currentSessionId);
    } else {
      const stored = PropertiesService.getUserProperties().getProperty('SEQ_' + sessionId);
      sequenceId = stored ? parseInt(stored, 10) + 1 : 1;
    }
    
    const messageResponse = sendAgentMessage(accessToken, currentSessionId, userMessage, sequenceId);
    PropertiesService.getUserProperties().setProperty('SEQ_' + currentSessionId, sequenceId.toString());
    
    const model = buildContentBlocks(messageResponse);
    const responseText = blocksToPlainText(model);
    Logger.log('Agent response: ' + responseText);
    Logger.log('Content blocks: ' + model.blocks.map(function(b) { return b.type; }).join(', '));

    // JSON stringify/parse to ensure clean serialization to client
    const cleanModel = JSON.parse(JSON.stringify(model));

    return {
      success: true,
      response: responseText,
      intro: cleanModel.intro,
      blocks: cleanModel.blocks,
      sessionId: currentSessionId
    };
    
  } catch (error) {
    Logger.log('Error: ' + error.toString());
    return { success: false, error: error.toString(), sessionId: sessionId };
  }
}

// ============================================================================
// DEBUGGING & TESTING
// ============================================================================

/**
 * Check current configuration
 */
function checkConfig() {
  const props = PropertiesService.getScriptProperties();
  Logger.log('=== CONFIGURATION ===');
  Logger.log('My Domain URL: ' + (props.getProperty('SF_MY_DOMAIN_URL') || 'NOT SET'));
  Logger.log('Client ID: ' + (props.getProperty('SF_CLIENT_ID') ? 'SET' : 'NOT SET'));
  Logger.log('Client Secret: ' + (props.getProperty('SF_CLIENT_SECRET') ? 'SET' : 'NOT SET'));
  Logger.log('Agent ID: ' + (props.getProperty('SF_AGENT_ID') || 'NOT SET'));
}

/**
 * Test the full Agent API flow
 */
function testAgentApiConnection() {
  Logger.log('=== TESTING AGENT API ===\n');
  
  // 1. Check config
  const agentId = getAgentId();
  const myDomain = getMyDomainUrl();
  Logger.log('My Domain: ' + myDomain);
  Logger.log('Agent ID: ' + agentId);
  
  if (!agentId || !myDomain) {
    Logger.log('ERROR: Configuration incomplete');
    return;
  }
  
  // 2. Get token
  Logger.log('\nGetting token...');
  let accessToken;
  try {
    accessToken = getAgentApiAccessToken();
    Logger.log('Token OK: ' + accessToken.substring(0, 20) + '...');
  } catch (e) {
    Logger.log('Token FAILED: ' + e.toString());
    return;
  }
  
  // 3. Create session
  Logger.log('\nCreating session...');
  let sessionId;
  try {
    const session = startAgentSession(accessToken);
    sessionId = session.sessionId;
    Logger.log('Session OK: ' + sessionId);
  } catch (e) {
    Logger.log('Session FAILED: ' + e.toString());
    return;
  }
  
  // 4. Send message
  Logger.log('\nSending message...');
  try {
    const response = sendAgentMessage(accessToken, sessionId, 'Hello, can you help me?', 1);
    const text = extractAgentResponseText(response);
    Logger.log('\n=== AGENT RESPONSE ===');
    Logger.log(text || JSON.stringify(response));
    Logger.log('======================\n');
  } catch (e) {
    Logger.log('Message FAILED: ' + e.toString());
  }
  
  // 5. End session
  try {
    endAgentSession(accessToken, sessionId);
    Logger.log('Session ended.');
  } catch (e) {}
  
  Logger.log('\n=== TEST COMPLETE ===');
}

/**
 * Check if Agent API is available in your org
 */
function checkAgentApiAvailability() {
  Logger.log('=== CHECKING AGENT API AVAILABILITY ===\n');
  
  try {
    const accessToken = getAgentApiAccessToken();
    const myDomainUrl = getMyDomainUrl();
    const agentId = getAgentId();
    
    Logger.log('Token: OK');
    Logger.log('Token preview: ' + accessToken.substring(0, 30) + '...');
    Logger.log('My Domain URL: ' + myDomainUrl);
    Logger.log('Agent ID: ' + agentId);
    Logger.log('Agent API Base URL: ' + AGENT_API_BASE_URL);
    Logger.log('\n');
    
    // Test endpoints on My Domain URL
    const myDomainEndpoints = [
      '/einstein/ai-agent/v1',
      '/einstein/ai-agent/v1/agents',
      '/services/data/v60.0/einstein',
      '/services/data/v60.0'
    ];
    
    Logger.log('--- Testing My Domain URL endpoints ---');
    for (const ep of myDomainEndpoints) {
      const fullUrl = myDomainUrl + ep;
      Logger.log('\nREQUEST: GET ' + fullUrl);
      
      const response = UrlFetchApp.fetch(fullUrl, {
        'method': 'get',
        'headers': { 'Authorization': 'Bearer ' + accessToken },
        'muteHttpExceptions': true
      });
      
      const code = response.getResponseCode();
      const responseText = response.getContentText();
      const responseHeaders = response.getAllHeaders();
      const status = code === 200 ? '✓' : '✗';
      
      Logger.log('RESPONSE CODE: ' + code + ' ' + status);
      Logger.log('RESPONSE HEADERS: ' + JSON.stringify(responseHeaders));
      Logger.log('RESPONSE BODY: ' + (responseText.length > 500 ? responseText.substring(0, 500) + '...' : responseText));
    }
    
    // Test endpoints on Agent API Base URL (api.salesforce.com)
    Logger.log('\n--- Testing Agent API Base URL endpoints ---');
    const agentApiEndpoints = [
      '/einstein/ai-agent/v1',
      '/einstein/ai-agent/v1/agents'
    ];
    
    if (agentId) {
      agentApiEndpoints.push('/einstein/ai-agent/v1/agents/' + agentId);
    }
    
    for (const ep of agentApiEndpoints) {
      const fullUrl = AGENT_API_BASE_URL + ep;
      Logger.log('\nREQUEST: GET ' + fullUrl);
      
      const response = UrlFetchApp.fetch(fullUrl, {
        'method': 'get',
        'headers': { 'Authorization': 'Bearer ' + accessToken },
        'muteHttpExceptions': true
      });
      
      const code = response.getResponseCode();
      const responseText = response.getContentText();
      const responseHeaders = response.getAllHeaders();
      const status = code === 200 ? '✓' : '✗';
      
      Logger.log('RESPONSE CODE: ' + code + ' ' + status);
      Logger.log('RESPONSE HEADERS: ' + JSON.stringify(responseHeaders));
      Logger.log('RESPONSE BODY: ' + (responseText.length > 500 ? responseText.substring(0, 500) + '...' : responseText));
    }
    
    Logger.log('\n=== TROUBLESHOOTING TIPS ===');
    Logger.log('If Agent API endpoints show 404:');
    Logger.log('- Agent API uses api.salesforce.com, NOT your My Domain URL');
    Logger.log('- Ensure your agent is Active in Setup > Agents');
    Logger.log('- Verify the Agent ID is correct');
    Logger.log('- Check that chatbot_api scope is enabled on your Connected App');
    Logger.log('- Verify your Salesforce edition supports Agent API');
    Logger.log('============================\n');
    
  } catch (e) {
    Logger.log('Error: ' + e.toString());
    Logger.log('Stack: ' + e.stack);
  }
}

/**
 * Lists the Agentforce agents (BotDefinition records) in the org with their IDs,
 * so an admin can find the 18-char Agent ID (0Xx...) to configure.
 * Run from the Apps Script editor after saving Client ID / Secret / My Domain URL,
 * then check View > Logs (or Executions).
 * @returns {Array<{id: string, developerName: string, label: string}>}
 */
function discoverAgents() {
  Logger.log('=== DISCOVER AGENTS ===\n');

  const myDomainUrl = getMyDomainUrl();
  if (!myDomainUrl) {
    Logger.log('ERROR: My Domain URL not configured. Save it via the Config dialog first.');
    return [];
  }

  var accessToken;
  try {
    accessToken = getAgentApiAccessToken();
  } catch (e) {
    Logger.log('ERROR: Could not get access token - check Client ID/Secret. ' + e.toString());
    return [];
  }

  // BotDefinition holds Agentforce agents; its key prefix is 0Xx (the Agent ID).
  const soql = 'SELECT Id, DeveloperName, MasterLabel FROM BotDefinition ORDER BY MasterLabel';
  const url = myDomainUrl + '/services/data/v60.0/query?q=' + encodeURIComponent(soql);

  const response = UrlFetchApp.fetch(url, {
    'method': 'get',
    'headers': { 'Authorization': 'Bearer ' + accessToken },
    'muteHttpExceptions': true
  });

  const code = response.getResponseCode();
  const body = response.getContentText();

  if (code !== 200) {
    Logger.log('FAILED (HTTP ' + code + '): ' + body);
    Logger.log('Tip: ensure the "api" scope is enabled and the integration user can read BotDefinition.');
    return [];
  }

  var records;
  try {
    records = (JSON.parse(body).records) || [];
  } catch (e) {
    Logger.log('Could not parse response: ' + e.toString());
    return [];
  }

  if (records.length === 0) {
    Logger.log('No agents (BotDefinition records) found for this user.');
    return [];
  }

  const agents = [];
  Logger.log('Found ' + records.length + ' agent(s):');
  for (var i = 0; i < records.length; i++) {
    const rec = records[i];
    const agent = { id: rec.Id, developerName: rec.DeveloperName, label: rec.MasterLabel };
    agents.push(agent);
    Logger.log('  [' + (i + 1) + '] ' + (agent.label || agent.developerName) + '  ->  Agent ID: ' + agent.id);
  }
  Logger.log('\n=== DISCOVER AGENTS COMPLETE ===');
  return agents;
}

/**
 * Quick test - send a message
 */
function quickTestMessage() {
  Logger.log('=== QUICK TEST ===\n');
  const result = sendMessageToAgent('Hello, can you help me?', null);
  Logger.log('Success: ' + result.success);
  if (result.success) {
    Logger.log('Response: ' + result.response);
  } else {
    Logger.log('Error: ' + result.error);
  }
}

/**
 * Test that sends two prompts and logs the full response (formatted + raw) for each.
 * Uses a single session so "the account" in the second prompt refers to the first.
 * Run from Apps Script editor and check View > Logs (or Executions).
 */
function testAccountAndOpportunitiesPrompts() {
  const prompts = [
    'Can you give me a summary of the account 001KY00000GgGU4YAN?',
    'Can you share me the list of opportunities for the account?'
  ];

  Logger.log('=== TEST: Account summary + Opportunities prompts ===\n');

  try {
    const accessToken = getAgentApiAccessToken();
    const sessionData = startAgentSession(accessToken);
    const sessionId = sessionData.sessionId;
    let sequenceId = 1;

    for (var i = 0; i < prompts.length; i++) {
      const prompt = prompts[i];
      Logger.log('----------------------------------------');
      Logger.log('PROMPT ' + (i + 1) + ': ' + prompt);
      Logger.log('----------------------------------------');

      const rawResponse = sendAgentMessage(accessToken, sessionId, prompt, sequenceId);
      sequenceId += 1;

      const model = buildContentBlocks(rawResponse);
      const formattedResponse = blocksToPlainText(model);

      Logger.log('\n--- Formatted response (what UI/slides get) ---');
      Logger.log(formattedResponse);

      Logger.log('\n--- Content blocks (what UI/slides render) ---');
      Logger.log('Intro: ' + (model.intro || '(none)'));
      Logger.log(describeBlocks(model.blocks));

      Logger.log('\n--- Raw API response (structure) ---');
      try {
        const rawJson = JSON.stringify(rawResponse);
        Logger.log(rawJson.length > 10000 ? rawJson.substring(0, 10000) + '\n... [truncated, total ' + rawJson.length + ' chars]' : rawJson);
      } catch (e) {
        Logger.log('Could not stringify: ' + e.toString());
      }

      Logger.log('\n');
    }

    endAgentSession(accessToken, sessionId);
    Logger.log('=== TEST COMPLETE ===');
  } catch (e) {
    Logger.log('TEST ERROR: ' + e.toString());
    Logger.log(e.stack);
  }
}

/**
 * Produces a short human-readable summary of a list of content blocks.
 */
function describeBlocks(blocks) {
  if (!blocks || blocks.length === 0) return '  (no blocks)';
  const lines = [];
  for (var i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    var detail = b.type;
    if (b.type === 'table') {
      detail += ' (' + (b.columns ? b.columns.length : 0) + ' cols x ' + (b.rows ? b.rows.length : 0) + ' rows, ' + (b.objectType || '') + ')';
    } else if (b.type === 'card') {
      detail += ' (' + (b.fields ? b.fields.length : 0) + ' fields, ' + (b.title || '') + ')';
    } else if (b.type === 'sections') {
      detail += ' (' + (b.sections ? b.sections.length : 0) + ' sections)';
    } else if (b.type === 'list') {
      detail += ' (' + (b.items ? b.items.length : 0) + ' items)';
    } else if (b.type === 'text') {
      detail += ' (' + (b.text ? b.text.length : 0) + ' chars)';
    }
    lines.push('  [' + (i + 1) + '] ' + detail);
  }
  return lines.join('\n');
}

/**
 * Offline test: runs buildContentBlocks() over representative payloads and logs
 * the resulting block model. No network/session needed - run from the editor.
 */
function testRendering() {
  Logger.log('=== testRendering: buildContentBlocks over sample payloads ===\n');

  const samples = {
    'Multi-record QueryRecords (-> table)': {
      messages: [{ type: 'Inform', message: 'Here are the opportunities.',
        result: [{ type: 'copilotActionOutput/QueryRecords_1', value: { result: [
          { sObjectInfo: { apiName: 'Opportunity', label: 'Opportunity' }, id: '006A', data: { Id: '006A', Name: 'Acme - 20k', StageName: 'Closed Won', CloseDate: '2025-09-10' } },
          { sObjectInfo: { apiName: 'Opportunity', label: 'Opportunity' }, id: '006B', data: { Id: '006B', Name: 'Acme - 15k', StageName: 'Proposal/Quote', CloseDate: '2025-10-01' } }
        ] } }] }]
    },
    'Single record (-> card)': {
      messages: [{ type: 'Inform', message: 'Here is the account.',
        result: [{ type: 'copilotActionOutput/QueryRecords_2', value: { result: [
          { sObjectInfo: { apiName: 'Account', label: 'Account' }, id: '001A', data: { Id: '001A', Name: 'Acme Corp', Industry: 'Insurance', AnnualRevenue: '5000000', Phone: '415-555-0101' } }
        ] } }] }]
    },
    'SummarizeRecord HTML (-> sections)': {
      messages: [{ type: 'Inform', message: 'Summary ready.',
        result: [{ type: 'copilotActionOutput/SummarizeRecord_1', value: { recordSummary:
          '<h2>Account Overview</h2><p>Acme Corp is a key account in the insurance sector.</p><h2>Open Cases</h2><p>3 open cases, 1 escalated.</p>' } }] }]
    },
    'Scalar array (-> list)': {
      messages: [{ type: 'Inform', message: 'Top products:',
        result: [{ type: 'copilotActionOutput/Custom_1', value: ['Product A', 'Product B', 'Product C'] }] }]
    },
    'Unknown object (-> card)': {
      messages: [{ type: 'Inform', message: 'Done.',
        result: [{ type: 'copilotActionOutput/CreateRecord_1', value: { recordId: '500A', status: 'New', subject: 'Follow up with customer' } }] }]
    },
    'Plain text only (-> text)': {
      messages: [{ type: 'Inform', message: 'I can help with accounts, opportunities and cases.' }]
    },
    'Top-level data[] QueryRecords (-> table)': {
      message: 'Here are the opportunities related to the account.',
      data: [{ type: 'copilotActionOutput/QueryRecords_9', value: { result: [
        { sObjectInfo: { apiName: 'Opportunity', label: 'Opportunity' }, id: '006X', data: { Id: '006X', Name: 'Acme Corp - 27k', StageName: 'Closed Won', CloseDate: '2025-09-10' } },
        { sObjectInfo: { apiName: 'Opportunity', label: 'Opportunity' }, id: '006Y', data: { Id: '006Y', Name: 'Acme Corp - 23k', StageName: 'Discovery', CloseDate: '2025-09-22' } }
      ] } }]
    }
  };

  const names = Object.keys(samples);
  for (var i = 0; i < names.length; i++) {
    const name = names[i];
    Logger.log('----------------------------------------');
    Logger.log(name);
    const model = buildContentBlocks(samples[name]);
    Logger.log('Intro: ' + (model.intro || '(none)'));
    Logger.log(describeBlocks(model.blocks));
    Logger.log('IR: ' + JSON.stringify(model.blocks));
    Logger.log('');
  }

  Logger.log('=== testRendering COMPLETE ===');
}
