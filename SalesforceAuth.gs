/**
 * Salesforce Authentication Module
 * Simplified for Agent API with Client Credentials flow
 * 
 * The Agent API uses Client Credentials flow which is simpler than OAuth2 Web Server flow.
 * No user authorization redirect is needed - just client ID and secret.
 * 
 * Reference: https://developer.salesforce.com/docs/ai/agentforce/guide/agent-api-get-started.html
 */

/**
 * Tests if we can successfully get an access token
 * This validates that the credentials are correct
 * @returns {boolean} True if authentication works
 */
function testAuthentication() {
  try {
    const token = getAgentApiAccessToken();
    return !!token;
  } catch (error) {
    Logger.log('Authentication test failed: ' + error.toString());
    return false;
  }
}

/**
 * Gets the stored instance URL (My Domain URL)
 * @returns {string|null} The instance URL or null if not set
 */
function getInstanceUrl() {
  return PropertiesService.getScriptProperties().getProperty('SF_MY_DOMAIN_URL');
}

/**
 * Validates the configuration by attempting to get a token
 * @returns {Object} Validation result
 */
function validateConfiguration() {
  const scriptProps = PropertiesService.getScriptProperties();
  
  const result = {
    clientId: !!scriptProps.getProperty('SF_CLIENT_ID'),
    clientSecret: !!scriptProps.getProperty('SF_CLIENT_SECRET'),
    myDomainUrl: !!scriptProps.getProperty('SF_MY_DOMAIN_URL'),
    agentId: !!scriptProps.getProperty('SF_AGENT_ID'),
    canAuthenticate: false,
    error: null
  };
  
  // If all settings are present, try to authenticate
  if (result.clientId && result.clientSecret && result.myDomainUrl) {
    try {
      const token = getAgentApiAccessToken();
      result.canAuthenticate = !!token;
    } catch (error) {
      result.error = error.toString();
    }
  }
  
  return result;
}

/**
 * Logs the current configuration status
 */
function logConfigurationStatus() {
  const validation = validateConfiguration();
  
  Logger.log('===========================================');
  Logger.log('CONFIGURATION STATUS');
  Logger.log('===========================================');
  Logger.log('Client ID: ' + (validation.clientId ? '✅ Set' : '❌ Not set'));
  Logger.log('Client Secret: ' + (validation.clientSecret ? '✅ Set' : '❌ Not set'));
  Logger.log('My Domain URL: ' + (validation.myDomainUrl ? '✅ Set' : '❌ Not set'));
  Logger.log('Agent ID: ' + (validation.agentId ? '✅ Set' : '❌ Not set'));
  Logger.log('');
  Logger.log('Authentication: ' + (validation.canAuthenticate ? '✅ Working' : '❌ Failed'));
  if (validation.error) {
    Logger.log('Error: ' + validation.error);
  }
  Logger.log('===========================================');
  
  return validation;
}

/**
 * Quick function to set all configuration at once
 * Useful for initial setup via the script editor
 * @param {string} clientId - The consumer key
 * @param {string} clientSecret - The consumer secret
 * @param {string} myDomainUrl - The My Domain URL
 * @param {string} agentId - The Agent ID
 */
function setConfiguration(clientId, clientSecret, myDomainUrl, agentId) {
  const scriptProps = PropertiesService.getScriptProperties();
  
  scriptProps.setProperties({
    'SF_CLIENT_ID': clientId,
    'SF_CLIENT_SECRET': clientSecret,
    'SF_MY_DOMAIN_URL': myDomainUrl.replace(/\/$/, ''), // Remove trailing slash
    'SF_AGENT_ID': agentId
  });
  
  Logger.log('Configuration saved!');
  
  // Validate
  const validation = validateConfiguration();
  Logger.log('Authentication test: ' + (validation.canAuthenticate ? 'PASSED' : 'FAILED'));
  
  return validation.canAuthenticate;
}

/**
 * Example of how to set configuration
 * Uncomment and modify the values, then run this function
 */
function exampleSetConfiguration() {
  // Uncomment and fill in your values:
  /*
  setConfiguration(
    'YOUR_CONSUMER_KEY_HERE',
    'YOUR_CONSUMER_SECRET_HERE',
    'https://yourdomain.my.salesforce.com',
    'YOUR_AGENT_ID_HERE'
  );
  */
  
  Logger.log('To use this function:');
  Logger.log('1. Uncomment the setConfiguration call above');
  Logger.log('2. Replace the placeholder values with your actual values');
  Logger.log('3. Run this function');
}
