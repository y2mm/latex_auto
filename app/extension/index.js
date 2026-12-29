const form = document.getElementById('apiKeyForm');
const controls = document.getElementById('settings');
const provider = document.getElementById('modelType');
const keyInput = document.getElementById('apiKeyInput');
const clearButton = document.getElementById('clearButton');
const result = document.getElementById('result');

function showConfiguration(configured) {
  const name = provider.selectedOptions[0].textContent;
  clearButton.hidden = !configured;
  clearButton.textContent = `Clear ${name} key`;
  result.textContent = configured
    ? `${name} key saved for this session.`
    : 'No API key saved.';
}

async function loadSettings() {
  try {
    const { settings } = await chrome.storage.session.get('settings');
    if (settings?.apiKey) provider.value = settings.modelType;
    showConfiguration(Boolean(settings?.apiKey));
    controls.disabled = false;
  } catch {
    result.textContent = 'Could not load settings. Reopen the popup to retry.';
  }
}

provider.addEventListener('change', () => {
  // A key entered for one provider should never be submitted to another.
  keyInput.value = '';
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const apiKey = keyInput.value.trim();
  if (!apiKey) {
    keyInput.value = '';
    keyInput.reportValidity();
    return;
  }

  controls.disabled = true;
  try {
    await chrome.storage.session.set({ settings: { modelType: provider.value, apiKey } });
    keyInput.value = '';
    showConfiguration(true);
  } catch {
    result.textContent = 'Could not save the key. Try again.';
  } finally {
    controls.disabled = false;
  }
});

clearButton.addEventListener('click', async () => {
  controls.disabled = true;
  try {
    await chrome.storage.session.remove('settings');
    keyInput.value = '';
    showConfiguration(false);
  } catch {
    result.textContent = 'Could not clear the key. Try again.';
  } finally {
    controls.disabled = false;
  }
});

loadSettings();
