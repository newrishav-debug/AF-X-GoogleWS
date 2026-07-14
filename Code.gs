/**
 * Salesforce Agentforce Integration for Google Slides
 * Main entry point and menu functions
 * 
 * Uses the Agentforce Agent API for direct communication with agents
 * Reference: https://developer.salesforce.com/docs/ai/agentforce/guide/agent-api-get-started.html
 * 
 * SETUP REQUIRED:
 * 1. Create an External Client App in Salesforce with Client Credentials flow
 * 2. Configure the app credentials and Agent ID via the Agentforce menu
 * 3. No OAuth callback or web app deployment needed!
 */

/**
 * Creates custom menu when presentation opens
 */
function onOpen() {
  const ui = SlidesApp.getUi();
  const menu = ui.createMenu('Agentforce');
  
  // Check if configuration is complete
  const configured = isConfigured();
  
  if (configured) {
    menu.addItem('Open Chat', 'showSidebar')
        .addSeparator()
        .addItem('Update Configuration', 'showConfigDialog')
        .addItem('Test Connection', 'testConnectionFromMenu')
        .addSeparator()
        .addItem('Clear Configuration', 'clearConfiguration');
  } else {
    menu.addItem('Configure Agentforce', 'showConfigDialog')
        .addSeparator()
        .addItem('Help: Find Agent ID', 'showAgentIdHelp');
  }
  
  menu.addToUi();
}

/**
 * Checks if the Agentforce API is configured
 * @returns {boolean} True if all required settings are present
 */
function isConfigured() {
  const scriptProps = PropertiesService.getScriptProperties();
  const clientId = scriptProps.getProperty('SF_CLIENT_ID');
  const clientSecret = scriptProps.getProperty('SF_CLIENT_SECRET');
  const myDomainUrl = scriptProps.getProperty('SF_MY_DOMAIN_URL');
  const agentId = scriptProps.getProperty('SF_AGENT_ID');
  
  return !!(clientId && clientSecret && myDomainUrl && agentId);
}

/**
 * For backward compatibility - checks if authorized (same as configured for Agent API)
 * @returns {boolean} True if configured
 */
function isAuthorized() {
  return isConfigured();
}

/**
 * For backward compatibility with existing code
 * @returns {boolean} True if credentials exist
 */
function hasCredentials() {
  const scriptProps = PropertiesService.getScriptProperties();
  const clientId = scriptProps.getProperty('SF_CLIENT_ID');
  const clientSecret = scriptProps.getProperty('SF_CLIENT_SECRET');
  return !!(clientId && clientSecret);
}

/**
 * Shows the chat sidebar
 */
function showSidebar() {
  if (!isConfigured()) {
    SlidesApp.getUi().alert(
      'Configuration Required',
      'Please configure Agentforce first using the Agentforce menu.',
      SlidesApp.getUi().ButtonSet.OK
    );
    return;
  }
  
  const html = HtmlService.createHtmlOutputFromFile('Sidebar')
    .setTitle('Agentforce Chat')
    .setWidth(400);
  SlidesApp.getUi().showSidebar(html);
}

/**
 * Shows configuration dialog
 */
function showConfigDialog() {
  const html = HtmlService.createHtmlOutputFromFile('Config')
    .setWidth(480)
    .setHeight(520);
  SlidesApp.getUi().showModalDialog(html, 'Configure Agentforce');
}

/**
 * Tests the connection from the menu
 */
function testConnectionFromMenu() {
  const ui = SlidesApp.getUi();
  
  if (!isConfigured()) {
    ui.alert('Not Configured', 'Please configure Agentforce first.', ui.ButtonSet.OK);
    return;
  }
  
  ui.alert('Testing...', 'Testing connection to Agentforce. Check the Apps Script logs for details.\n\nRunning testAgentApiConnection()...', ui.ButtonSet.OK);
  
  // Run the test
  testAgentApiConnection();
}

/**
 * Shows help for finding the Agent ID
 */
function showAgentIdHelp() {
  const html = HtmlService.createHtmlOutput(
    '<!DOCTYPE html>' +
    '<html><head>' +
    '<style>' +
    'body { font-family: "Google Sans", Arial, sans-serif; padding: 20px; line-height: 1.6; }' +
    'h3 { color: #1a73e8; margin-top: 0; }' +
    'ol { padding-left: 20px; }' +
    'li { margin-bottom: 10px; }' +
    'code { background: #f5f5f5; padding: 2px 6px; border-radius: 3px; font-size: 12px; }' +
    '.note { background: #fff3cd; padding: 10px; border-radius: 4px; margin-top: 15px; font-size: 13px; }' +
    '</style>' +
    '</head><body>' +
    '<h3>How to Find Your Agent ID</h3>' +
    '<ol>' +
    '<li><strong>From Agent Builder URL:</strong><br>' +
    'Open your agent in Agent Builder and look at the URL:<br>' +
    '<code>...lightning/setup/Einstein.../page?agentId=<strong>0XxXXXXXXXXXXXXXXX</strong></code></li>' +
    '<li><strong>From Setup:</strong><br>' +
    'Go to Setup → Agents → Click on your agent<br>' +
    'The ID is in the URL or can be found in the agent details</li>' +
    '<li><strong>Via Apps Script:</strong><br>' +
    'After configuring credentials, run <code>discoverAgents()</code> in the Apps Script editor to list all agents with their IDs</li>' +
    '</ol>' +
    '<div class="note">' +
    '<strong>Note:</strong> The Agent ID is an 18-character Salesforce ID that starts with "0Xx" or similar.' +
    '</div>' +
    '</body></html>'
  ).setWidth(500).setHeight(380);
  
  SlidesApp.getUi().showModalDialog(html, 'Finding Your Agent ID');
}

/**
 * Clears all stored configuration
 */
function clearConfiguration() {
  const ui = SlidesApp.getUi();
  const response = ui.alert(
    'Clear Configuration?',
    'This will remove all stored credentials and settings. You will need to reconfigure to use Agentforce.',
    ui.ButtonSet.YES_NO
  );
  
  if (response === ui.Button.YES) {
    // Clear script properties
    PropertiesService.getScriptProperties().deleteAllProperties();
    
    // Clear user properties (session data)
    PropertiesService.getUserProperties().deleteAllProperties();
    
    ui.alert('Configuration Cleared', 'All settings have been removed. Please reconfigure to use Agentforce.', ui.ButtonSet.OK);
  }
}

/**
 * Gets the current authorization/configuration status for the sidebar
 * @returns {Object} Status object
 */
function getAuthStatus() {
  return {
    isAuthorized: isConfigured(),
    hasCredentials: hasCredentials()
  };
}

/**
 * Ends the current chat session (clears session data)
 */
function endChatSession() {
  // Clear session-related user properties
  const userProps = PropertiesService.getUserProperties();
  const keys = userProps.getKeys();
  
  keys.forEach(key => {
    if (key.startsWith('SEQ_') || key.startsWith('SEQUENCE_') || key.startsWith('SESSION_')) {
      userProps.deleteProperty(key);
    }
  });
  
  return { success: true };
}

// Legacy function stubs for backward compatibility
function disconnectSalesforce() {
  clearConfiguration();
}

function showAuthorizationDialog() {
  showConfigDialog();
}

function getCallbackUrl() {
  return 'Not needed - Agent API uses Client Credentials flow';
}

function logCallbackUrl() {
  Logger.log('OAuth callback is not needed for Agent API.');
  Logger.log('The Agent API uses the Client Credentials flow which does not require user authorization.');
  return 'N/A';
}

// Keep saveCredentials for backward compatibility but redirect to new function
function saveCredentials(credentials) {
  return saveAgentConfig(credentials);
}

/**
 * Adds content to the current slide by rendering the normalized block model.
 * @param {string} content - Plain-text fallback used when no blocks are present
 * @param {Object} renderModel - { intro, blocks } from buildContentBlocks()
 * @returns {Object} Result object with success status
 */
function addContentToSlide(content, renderModel) {
  try {
    const slide = getTargetSlide();
    const blocks = renderModel && renderModel.blocks ? renderModel.blocks : null;

    // No structured blocks -> plain text fallback
    if (!blocks || blocks.length === 0) {
      return addTextBoxToSlide(slide, content);
    }

    var yPos = 30;
    const intro = renderModel.intro || '';
    if (intro) {
      yPos = addSlideTitle(slide, intro, yPos);
    }

    for (var i = 0; i < blocks.length; i++) {
      if (yPos > 480) break; // don't overflow the slide
      yPos = renderBlockToSlide(slide, blocks[i], yPos);
    }

    return { success: true, message: 'Content added to slide' };

  } catch (error) {
    Logger.log('Error adding to slide: ' + error.toString());
    return { success: false, error: error.toString() };
  }
}

/**
 * Resolves the slide to render onto (current selection, else first, else new).
 */
function getTargetSlide() {
  const presentation = SlidesApp.getActivePresentation();
  const selection = presentation.getSelection();
  if (selection && selection.getCurrentPage()) {
    return selection.getCurrentPage().asSlide();
  }
  const slides = presentation.getSlides();
  if (slides.length > 0) return slides[0];
  return presentation.appendSlide(SlidesApp.PredefinedLayout.BLANK);
}

/**
 * Dispatches a single block to the matching slide renderer. Each renderer
 * returns the next vertical position so blocks stack down the slide.
 */
function renderBlockToSlide(slide, block, yPos) {
  switch (block.type) {
    case 'table': return addTableBlock(slide, block, yPos);
    case 'card': return addCardBlock(slide, block, yPos);
    case 'sections': return addSectionsBlock(slide, block, yPos);
    case 'list': return addListBlock(slide, block, yPos);
    case 'text':
    default: return addTextBlock(slide, block.text || '', yPos);
  }
}

/**
 * Adds a bold blue title line and returns the next y position.
 */
function addSlideTitle(slide, text, yPos) {
  const box = slide.insertTextBox(text);
  box.setLeft(50);
  box.setTop(yPos);
  box.setWidth(620);
  box.setHeight(30);
  box.getText().getTextStyle()
    .setFontSize(14)
    .setFontFamily('Arial')
    .setBold(true)
    .setForegroundColor('#1a73e8');
  return yPos + 40;
}

/**
 * Adds a plain text box to the slide
 */
function addTextBoxToSlide(slide, content) {
  const textBox = slide.insertTextBox(content);
  
  textBox.setLeft(50);
  textBox.setTop(100);
  textBox.setWidth(600);
  textBox.setHeight(300);
  
  const textRange = textBox.getText();
  textRange.getTextStyle()
    .setFontSize(14)
    .setFontFamily('Arial');
  
  return { success: true, message: 'Content added to slide' };
}

/**
 * Renders a table block (multi-record) as a styled table. Columns, formatting
 * and status coloring are all driven by the normalized block (object-agnostic).
 */
function addTableBlock(slide, block, yPos) {
  const columns = block.columns || [];
  const rows = block.rows || [];
  const sentiments = block.rowSentiments || [];
  if (columns.length === 0 || rows.length === 0) return yPos;

  const cfg = getRenderConfig();
  const maxRows = cfg.maxTableRows || 10;
  const numDataRows = Math.min(rows.length, maxRows);
  const numCols = columns.length;

  const table = slide.insertTable(numDataRows + 1, numCols);
  table.setLeft(50);
  table.setTop(yPos);

  // Header row
  const headerRow = table.getRow(0);
  for (var c = 0; c < numCols; c++) {
    const cell = headerRow.getCell(c);
    cell.getText().setText(String(columns[c].label || ''));
    cell.getText().getTextStyle()
      .setFontSize(12)
      .setFontFamily('Arial')
      .setBold(true)
      .setForegroundColor('#FFFFFF');
    cell.getFill().setSolidFill('#1a73e8');
  }

  // Data rows
  for (var r = 0; r < numDataRows; r++) {
    const row = table.getRow(r + 1);
    for (var c2 = 0; c2 < numCols; c2++) {
      const key = columns[c2].key;
      const value = rows[r][key] || '';
      const cell = row.getCell(c2);
      cell.getText().setText(String(value));
      cell.getText().getTextStyle().setFontSize(11).setFontFamily('Arial');

      if (r % 2 === 1) {
        cell.getFill().setSolidFill('#f8f9fa');
      }

      const sentiment = sentiments[r] ? sentiments[r][key] : '';
      if (sentiment) {
        cell.getText().getTextStyle().setForegroundColor(sentimentColor(sentiment));
      }
    }
  }

  var newY = yPos + table.getHeight() + 15;

  if (rows.length > numDataRows) {
    const label = block.objectType ? block.objectType.toLowerCase() : 'rows';
    const noteBox = slide.insertTextBox('... and ' + (rows.length - numDataRows) + ' more ' + label);
    noteBox.setLeft(50);
    noteBox.setTop(newY);
    noteBox.setWidth(320);
    noteBox.setHeight(20);
    noteBox.getText().getTextStyle()
      .setFontSize(10)
      .setFontFamily('Arial')
      .setItalic(true)
      .setForegroundColor('#5f6368');
    newY += 25;
  }

  return newY;
}

/**
 * Renders a card block (single record / key-value) as a 2-column label/value table.
 */
function addCardBlock(slide, block, yPos) {
  const fields = block.fields || [];
  if (fields.length === 0) return yPos;

  var y = yPos;
  if (block.title && block.title !== 'Records') {
    y = addSlideTitle(slide, block.title, y);
  }

  const shown = fields.slice(0, 12);
  const table = slide.insertTable(shown.length, 2);
  table.setLeft(50);
  table.setTop(y);

  for (var i = 0; i < shown.length; i++) {
    const labelCell = table.getRow(i).getCell(0);
    labelCell.getText().setText(String(shown[i].label || ''));
    labelCell.getText().getTextStyle()
      .setFontSize(11)
      .setFontFamily('Arial')
      .setBold(true)
      .setForegroundColor('#5f6368');
    labelCell.getFill().setSolidFill('#f8f9fa');

    const valueCell = table.getRow(i).getCell(1);
    valueCell.getText().setText(String(shown[i].value || ''));
    valueCell.getText().getTextStyle().setFontSize(11).setFontFamily('Arial');
    if (shown[i].kind === 'status' && shown[i].sentiment) {
      valueCell.getText().getTextStyle().setForegroundColor(sentimentColor(shown[i].sentiment));
    }
  }

  return y + table.getHeight() + 15;
}

/**
 * Renders a sections block (summary) as titled text blocks.
 */
function addSectionsBlock(slide, block, yPos) {
  const sections = block.sections || [];
  if (sections.length === 0) return yPos;

  var y = yPos;
  for (var i = 0; i < sections.length; i++) {
    if (y > 480) break;
    const section = sections[i];

    if (section.title) {
      const headerBox = slide.insertTextBox(section.title);
      headerBox.setLeft(50);
      headerBox.setTop(y);
      headerBox.setWidth(620);
      headerBox.setHeight(22);
      headerBox.getText().getTextStyle()
        .setFontSize(12)
        .setFontFamily('Arial')
        .setBold(true)
        .setForegroundColor('#202124');
      y += 24;
    }

    if (section.content) {
      const contentBox = slide.insertTextBox(section.content);
      contentBox.setLeft(50);
      contentBox.setTop(y);
      contentBox.setWidth(620);

      const lineCount = Math.ceil(section.content.length / 80) + section.content.split('\n').length;
      const height = Math.min(Math.max(lineCount * 16, 30), 120);
      contentBox.setHeight(height);

      contentBox.getText().getTextStyle()
        .setFontSize(11)
        .setFontFamily('Arial')
        .setForegroundColor('#5f6368');
      y += height + 10;
    }
  }

  return y;
}

/**
 * Renders a list block as a bulleted text box.
 */
function addListBlock(slide, block, yPos) {
  const items = block.items || [];
  if (items.length === 0) return yPos;

  var y = yPos;
  if (block.title) {
    y = addSlideTitle(slide, block.title, y);
  }

  const text = items.map(function(it) { return '\u2022 ' + it; }).join('\n');
  const box = slide.insertTextBox(text);
  box.setLeft(50);
  box.setTop(y);
  box.setWidth(620);
  const height = Math.min(Math.max(items.length * 18, 30), 300);
  box.setHeight(height);
  box.getText().getTextStyle()
    .setFontSize(11)
    .setFontFamily('Arial')
    .setForegroundColor('#202124');

  return y + height + 10;
}

/**
 * Renders a plain text block, returning the next y position.
 */
function addTextBlock(slide, text, yPos) {
  if (!text) return yPos;
  const box = slide.insertTextBox(text);
  box.setLeft(50);
  box.setTop(yPos);
  box.setWidth(620);
  const lineCount = Math.ceil(text.length / 80) + text.split('\n').length;
  const height = Math.min(Math.max(lineCount * 16, 30), 200);
  box.setHeight(height);
  box.getText().getTextStyle()
    .setFontSize(12)
    .setFontFamily('Arial')
    .setForegroundColor('#202124');
  return yPos + height + 10;
}
