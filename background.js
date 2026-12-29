// Service Worker for JobFlow extension

// Initialize on install
chrome.runtime.onInstalled.addListener(() => {
  console.log('JobFlow extension installed');
  
  // Initialize storage with default values
  chrome.storage.local.get(['userProfile', 'templates', 'settings'], (result) => {
    if (!result.userProfile) {
      chrome.storage.local.set({
        userProfile: {},
        templates: [],
        settings: {
          autoDetect: true,
          smartMatching: true
        }
      });
    }
  });
});

// Handle API calls for future Claude integration
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'analyzeFormWithAI') {
    // Future: Call Claude API for smart field detection
    console.log('AI analysis requested for:', request.fields);
    sendResponse({ status: 'pending' });
  }
  
  if (request.action === 'getSettings') {
    chrome.storage.local.get(['settings'], (result) => {
      sendResponse(result.settings || {});
    });
    return true; // keep the channel open for the async reply
  }
});

// Log for debugging
console.log('JobFlow Background Service Worker loaded');
