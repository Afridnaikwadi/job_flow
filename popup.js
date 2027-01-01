// State management
let currentTabId = null;
let currentFields = []; // detected fields, each with its frameId and match

const CURRENT_PROFILE = 'profile'; // dropdown value for "use My Data as it is now"

const SENSITIVE_WARNING = 'Saved data isn\'t encrypted. Don\'t keep ID, card or password details here.';

const BASIC_FIELDS = ['fullName', 'email', 'phone', 'location', 'linkedin', 'github', 'yearsExperience'];

// Each template type starts with questions that are common on that kind of form.
const TEMPLATE_TYPES = {
  job: {
    name: 'Job',
    questions: [
      'Notice period',
      'Current CTC',
      'Expected CTC',
      'Current company',
      'Current job title',
      'Skills'
    ]
  },
  college: {
    name: 'College',
    questions: ['College, Institute', 'University', 'Degree', 'Branch, Specialization', 'Graduation year', 'CGPA']
  },
  personal: { name: 'Personal', questions: ['Address', 'State', 'Pincode'] },
  other: { name: 'Other', questions: [] }
};

const OUTCOME_LABELS = {
  'filled': '✓ Filled',
  'already-answered': 'Left alone: already has an answer',
  'needs-manual-choice': 'Please choose this one yourself',
  'no-matching-option': 'No matching option in the list',
  'left-unticked': 'Left unticked, as you answered No',
  'rejected': 'The page did not accept this. Enter it yourself',
  'too-long': 'Your answer is too long for this box',
  'missing': 'The page changed. Detect fields again',
  'no-profile-value': 'Nothing saved for this in your data'
};

// Tab switching
function openTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.tab-content').forEach(tab => tab.classList.toggle('active', tab.id === tabName));
  
  if (tabName === 'templates') loadTemplates();
  if (tabName === 'fill') loadTemplatesForFill();
  if (tabName === 'profile' && !hasUnsavedChanges) loadEditor();
}

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => openTab(btn.dataset.tab));
});

// ============ MY DATA TAB ============
// Edits either My Data or one template.
let editTarget = CURRENT_PROFILE; // or a template's index, as a string
let hasUnsavedChanges = false;

// Shows a message and returns true if there are edits that would be lost or ignored.
function blockedByUnsavedChanges(statusId) {
  if (hasUnsavedChanges) {
    showStatus(statusId, 'You have unsaved changes in My Data. Save them first.', 'error');
  }
  return hasUnsavedChanges;
}

async function loadEditor() {
  const { userProfile, templates = [] } = await chrome.storage.local.get(['userProfile', 'templates']);
  const data = (editTarget === CURRENT_PROFILE ? userProfile : templates[editTarget]?.data) || {};
  
  const select = document.getElementById('edit-target');
  select.replaceChildren(
    new Option('My Data', CURRENT_PROFILE),
    ...templates.map((template, index) => new Option(`Template: ${template.name}`, index))
  );
  select.value = editTarget;
  
  BASIC_FIELDS.forEach(id => { document.getElementById(id).value = data[id] || ''; });
  document.getElementById('custom-fields').replaceChildren(...(data.customFields || []).map(createCustomFieldRow));
  hasUnsavedChanges = false;
}

function createCustomFieldRow({ label = '', answer = '' } = {}) {
  const labelInput = createElement('input', 'custom-label');
  labelInput.type = 'text';
  labelInput.placeholder = 'Name on the form, e.g. Notice period';
  labelInput.setAttribute('aria-label', 'Field name');
  labelInput.value = label;
  
  const answerInput = createElement('textarea', 'custom-answer');
  answerInput.rows = 1;
  answerInput.placeholder = 'Your answer';
  answerInput.setAttribute('aria-label', 'Your answer');
  answerInput.value = answer;
  
  const removeButton = createElement('button', 'btn-small btn-secondary', 'Remove');
  const warning = createElement('div', 'custom-warning', SENSITIVE_WARNING);
  
  const row = createElement('div', 'custom-field');
  row.append(labelInput, removeButton, answerInput, warning);
  
  const updateWarning = () => {
    warning.hidden = !JobFlowMatcher.isSensitive(labelInput.value, answerInput.value);
  };
  row.addEventListener('input', updateWarning);
  removeButton.addEventListener('click', () => {
    row.remove();
    hasUnsavedChanges = true;
  });
  updateWarning();
  return row;
}

function addCustomField() {
  const row = createCustomFieldRow();
  document.getElementById('custom-fields').append(row);
  row.querySelector('.custom-label').focus();
}

async function saveEditor() {
  const customFields = Array.from(document.querySelectorAll('.custom-field'), row => ({
    label: row.querySelector('.custom-label').value.trim(),
    answer: row.querySelector('.custom-answer').value.trim()
  })).filter(field => field.label || field.answer);
  
  if (customFields.some(field => !field.label)) {
    showStatus('profile-status', 'Give every answer a field name', 'error');
    return;
  }
  
  const data = { customFields };
  BASIC_FIELDS.forEach(id => { data[id] = document.getElementById(id).value.trim(); });
  
  if (editTarget === CURRENT_PROFILE) {
    await chrome.storage.local.set({ userProfile: data });
  } else {
    const { templates } = await chrome.storage.local.get('templates');
    templates[editTarget].data = data;
    await chrome.storage.local.set({ templates });
  }
  hasUnsavedChanges = false;
  showStatus('profile-status', editTarget === CURRENT_PROFILE ? 'My Data saved' : 'Template saved', 'success');
}

document.getElementById('edit-target').addEventListener('change', (e) => {
  if (blockedByUnsavedChanges('profile-status')) {
    e.target.value = editTarget;
    return;
  }
  editTarget = e.target.value;
  loadEditor();
});
document.getElementById('editor').addEventListener('input', () => { hasUnsavedChanges = true; });
document.getElementById('add-field-btn').addEventListener('click', addCustomField);
document.getElementById('save-profile-btn').addEventListener('click', saveEditor);

// ============ TEMPLATES TAB ============
function loadTemplates() {
  chrome.storage.local.get(['templates'], (result) => {
    const templates = result.templates || [];
    const templatesList = document.getElementById('templates-list');
    
    if (templates.length === 0) {
      templatesList.replaceChildren(createNote('No templates yet. Create one!'));
      return;
    }
    
    templatesList.replaceChildren(...templates.map(createTemplateItem));
  });
}

function createTemplateItem(template, index) {
  const editButton = createElement('button', 'btn-small btn-secondary template-edit', 'Edit');
  editButton.addEventListener('click', () => editTemplate(index));
  const deleteButton = createElement('button', 'btn-small btn-secondary template-delete', 'Delete');
  deleteButton.addEventListener('click', () => deleteTemplate(index, template.name));
  
  const buttons = createElement('div', 'template-buttons');
  buttons.append(editButton, deleteButton);
  const details = createElement('div', 'template-fields',
    `Type: ${templateTypeName(template)} • ${countAnswers(template.data)} answers`);
  details.append(buttons);
  
  const item = createElement('div', 'template-item');
  item.append(createElement('div', 'template-name', template.name), details);
  return item;
}

function templateTypeName(template) {
  return TEMPLATE_TYPES[template.type]?.name || template.type; // older types, e.g. "backend"
}

function countAnswers(data = {}) {
  const basic = BASIC_FIELDS.filter(id => data[id]).length;
  return basic + (data.customFields || []).filter(field => field.answer).length;
}

function editTemplate(index) {
  if (blockedByUnsavedChanges('templates-status')) return;
  editTarget = String(index);
  openTab('profile');
}

async function createTemplate() {
  if (blockedByUnsavedChanges('templates-status')) return;
  
  const nameInput = document.getElementById('template-name');
  const name = nameInput.value.trim();
  const type = document.getElementById('template-type').value;
  const { userProfile = {}, templates = [] } = await chrome.storage.local.get(['userProfile', 'templates']);
  
  if (!name) {
    showStatus('templates-status', 'Please enter a template name', 'error');
    return;
  }
  if (templates.some(template => template.name.toLowerCase() === name.toLowerCase())) {
    showStatus('templates-status', `You already have a template called "${name}"`, 'error');
    return;
  }
  
  // A template is a copy: later changes to My Data don't change it.
  const customFields = [...(userProfile.customFields || [])];
  TEMPLATE_TYPES[type].questions
    .filter(label => !customFields.some(field => JobFlowMatcher.isSameQuestion(field.label, label)))
    .forEach(label => customFields.push({ label, answer: '' }));
  
  templates.push({ name, type, data: { ...userProfile, customFields }, createdAt: new Date().toISOString() });
  await chrome.storage.local.set({ templates });
  
  nameInput.value = '';
  editTemplate(templates.length - 1);
  showStatus('profile-status', `Template "${name}" created. Add your answers and save.`, 'success');
}

async function deleteTemplate(index, name) {
  if (blockedByUnsavedChanges('templates-status')) return;
  if (!confirm(`Delete the template "${name}" and its answers?`)) return;
  
  const { templates } = await chrome.storage.local.get('templates');
  templates.splice(index, 1);
  await chrome.storage.local.set({ templates });
  
  // Templates are selected by position, which has just changed.
  editTarget = CURRENT_PROFILE;
  document.getElementById('template-select').value = CURRENT_PROFILE;
  showStatus('templates-status', 'Template deleted', 'success');
  loadTemplates();
}

document.getElementById('create-template-btn').addEventListener('click', createTemplate);

// ============ FILL FORM TAB ============
function loadTemplatesForFill() {
  chrome.storage.local.get(['templates'], (result) => {
    const templates = result.templates || [];
    const select = document.getElementById('template-select');
    const previous = select.value;
    
    select.replaceChildren(
      new Option('My Data', CURRENT_PROFILE),
      ...templates.map((template, index) => new Option(`${template.name} (${templateTypeName(template)})`, index))
    );
    if (previous) select.value = previous;
    if (select.selectedIndex === -1) select.value = CURRENT_PROFILE; // template was deleted
  });
}

async function getSelectedData() {
  const selected = document.getElementById('template-select').value;
  const { userProfile, templates } = await chrome.storage.local.get(['userProfile', 'templates']);
  if (selected === CURRENT_PROFILE) return userProfile || {};
  return templates?.[selected]?.data || {};
}

// Works out which saved answer each detected field would get.
async function updateMatches() {
  const data = await getSelectedData();
  const usedCustomFields = new Set();
  
  currentFields.forEach(field => {
    field.outcome = undefined;
    field.isRepeat = false;
    field.match = JobFlowMatcher.resolve(field, data);
    if (!field.match?.isCustom) return;
    
    // Rows that repeat a question, such as a work history with several "Company"
    // boxes, are about different things. Only the first gets the answer.
    const text = JobFlowMatcher.normalize(field.label || field.name || field.placeholder);
    const question = JSON.stringify([field.frameId, field.match.name, text]);
    field.isRepeat = usedCustomFields.has(question);
    if (field.isRepeat) field.match = null;
    usedCustomFields.add(question);
  });
  displayFields();
  return data;
}

async function detectFields() {
  currentFields = [];
  document.getElementById('form-fields').style.display = 'none';
  document.getElementById('embedded-sites').replaceChildren();
  
  let frames;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    currentTabId = tab.id;
    const target = { tabId: currentTabId, allFrames: true };
    await chrome.scripting.executeScript({ target, files: ['content.js'] });
    frames = await chrome.scripting.executeScript({ target, func: () => JobFlow.detectFields() });
  } catch (error) {
    console.warn('JobFlow could not read this tab:', error);
    showStatus('fill-status', 'JobFlow can\'t read this page. Open a page with a form and try again.', 'error');
    return;
  }
  
  currentFields = frames.flatMap(({ frameId, result }) =>
    (result || []).map(field => ({ ...field, frameId }))
  );
  await updateMatches();
  await offerEmbeddedSites();
  
  if (currentFields.length === 0) {
    showStatus('fill-status', 'No form fields found on this page', 'error');
    return;
  }
  const matched = currentFields.filter(field => field.match).length;
  showStatus('fill-status', `Found ${currentFields.length} fields, ${matched} match your data`, 'success');
}

// Opening the popup only gives access to the page itself. A form embedded from another
// site needs the user's permission for that site.
async function offerEmbeddedSites() {
  const [{ result: origins }] = await chrome.scripting.executeScript({
    target: { tabId: currentTabId },
    func: () => JobFlow.getEmbeddedSites()
  });
  
  for (const origin of origins || []) {
    const permission = { origins: [`${new URL(origin).protocol}//${new URL(origin).hostname}/*`] };
    if (await chrome.permissions.contains(permission)) continue;
    
    const host = new URL(origin).hostname;
    const allowButton = createElement('button', 'btn-small btn-secondary', 'Allow');
    allowButton.addEventListener('click', async () => {
      // Chrome may close the popup while it asks. The permission is still saved.
      if (await chrome.permissions.request(permission)) detectFields();
    });
    const notice = createElement('div', 'embedded-site',
      `Part of this page comes from ${host}. If the form is there, allow JobFlow to read it.`);
    notice.append(allowButton);
    document.getElementById('embedded-sites').append(notice);
  }
}

function displayFields() {
  const fieldsList = document.getElementById('form-fields');
  fieldsList.style.display = 'block';
  
  if (currentFields.length === 0) {
    fieldsList.replaceChildren(createNote('No form fields found on this page'));
    return;
  }
  
  fieldsList.replaceChildren(...currentFields.map(field => {
    let match = field.match ? `matches ${field.match.name}` : 'no match';
    if (JobFlowMatcher.isConsent(field)) match = 'your decision, never filled';
    let detail = field.outcome ? OUTCOME_LABELS[field.outcome] : `${field.type} • ${match}`;
    if (field.outcome === 'filled' && field.match.place && field.type === 'text') {
      detail += '. Pick a suggestion if the page shows a list';
    }
    
    const item = createElement('div', 'field-item');
    item.append(createElement('div', 'field-label', fieldTitle(field)), createElement('div', 'field-type', detail));
    if (canAddAnswer(field)) {
      const addButton = createElement('button', 'btn-small btn-secondary field-add', '+ Add');
      addButton.addEventListener('click', () => {
        addButton.remove();
        item.append(createAnswerForm(field));
        item.querySelector('.custom-answer').focus();
        item.scrollIntoView({ block: 'nearest' });
      });
      item.prepend(addButton);
    }
    return item;
  }));
}

function fieldTitle(field) {
  return field.label || field.placeholder || field.name || field.id || 'Unnamed field';
}

// The form's own wording as a field name. Commas would split it into several names.
function fieldNameFor(field) {
  return fieldTitle(field).replace(/[,*]/g, ' ').replace(/\s+/g, ' ').trim();
}

function canAddAnswer(field) {
  if (field.match?.value || field.isRepeat || JobFlowMatcher.isConsent(field)) return false;
  // Don't offer it where a saved answer still wouldn't be used, e.g. in a References section.
  const match = JobFlowMatcher.resolve(field, { customFields: [{ label: fieldNameFor(field), answer: 'yes' }] });
  return Boolean(match?.isCustom);
}

async function getFieldOptions(field) {
  if (field.type !== 'dropdown') return field.options;
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: currentTabId, frameIds: [field.frameId] },
      func: key => JobFlow.getOptions(key),
      args: [field.key]
    });
    return result || [];
  } catch (error) {
    console.warn('JobFlow could not read the choices:', error);
    return [];
  }
}

async function getAnsweredCustomFields() {
  return ((await getSelectedData()).customFields || []).filter(field => field.answer);
}

// Shown inside a detected field's row, to save an answer without leaving the list.
function createAnswerForm(field) {
  // A question that allows several answers gets a list of boxes instead of a dropdown.
  const allowsSeveral = field.type === 'checkboxes';
  const optionList = createElement('div', 'answer-options');
  optionList.hidden = true;
  const optionSelect = createElement('select', 'answer-option');
  optionSelect.setAttribute('aria-label', 'Your answer');
  optionSelect.hidden = true;
  getFieldOptions(field).then(options => {
    if (options.length === 0) return;
    // Offer the form's own choices, because only an exact match can be filled.
    if (allowsSeveral) {
      const chosen = field.answer.split('\n');
      optionList.append(...options.map(text => createOptionBox(text, chosen.includes(text))));
      updateForm();
      return;
    }
    optionSelect.append(new Option('Choose your answer', ''), ...options.map(text => new Option(text)));
    if (options.includes(field.answer)) optionSelect.value = field.answer;
    updateForm();
  });
  
  const reuseSelect = createElement('select', 'answer-reuse');
  reuseSelect.setAttribute('aria-label', 'Which answer to use');
  reuseSelect.hidden = true;
  reuseSelect.append(new Option('New answer', ''));
  getAnsweredCustomFields().then(fields => {
    reuseSelect.append(...fields.map(({ label }) => new Option(`Same as: ${label}`, label)));
    reuseSelect.hidden = fields.length === 0;
    form.closest('.field-item')?.scrollIntoView({ block: 'nearest' }); // the form just grew
  });
  
  const answerInput = createElement('textarea', 'custom-answer');
  answerInput.rows = 1;
  answerInput.placeholder = 'Your answer';
  answerInput.setAttribute('aria-label', 'Your answer');
  answerInput.value = field.answer;
  
  const warning = createElement('div', 'custom-warning', SENSITIVE_WARNING);
  const updateForm = () => {
    const isReusing = reuseSelect.value !== '';
    const hasList = optionList.childElementCount > 0;
    const hasSelect = optionSelect.options.length > 0;
    optionList.hidden = isReusing || !hasList;
    optionSelect.hidden = isReusing || !hasSelect;
    answerInput.hidden = isReusing || hasList || hasSelect;
    warning.hidden = answerInput.hidden || !JobFlowMatcher.isSensitive(fieldNameFor(field), answerInput.value);
  };
  const saveButton = createElement('button', 'btn-small btn-primary answer-save', 'Save answer');
  saveButton.addEventListener('click', () => {
    let answer = answerInput.value.trim();
    if (!optionSelect.hidden) answer = optionSelect.value;
    if (!optionList.hidden) {
      answer = Array.from(optionList.querySelectorAll('input:checked'), box => box.value).join('\n');
    }
    saveAnswer(field, answer, reuseSelect.value);
  });
  
  const form = createElement('div', 'answer-form');
  form.append(reuseSelect, optionSelect, optionList, answerInput, warning, saveButton);
  form.addEventListener('input', updateForm);
  updateForm();
  return form;
}

function createOptionBox(text, isChecked) {
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.value = text;
  box.checked = isChecked;
  const label = createElement('label', 'answer-box');
  label.append(box, text);
  return label;
}

// Saves to whichever data is selected under "Fill using".
async function saveAnswer(field, answer, reuseLabel) {
  if (blockedByUnsavedChanges('fill-status')) return;
  if (!answer && !reuseLabel) {
    showStatus('fill-status', 'Add an answer first', 'error');
    return;
  }
  
  const selected = document.getElementById('template-select').value;
  const stored = await chrome.storage.local.get(['userProfile', 'templates']);
  const data = (selected === CURRENT_PROFILE ? stored.userProfile : stored.templates[selected].data) || {};
  const customFields = data.customFields || [];
  
  const label = fieldNameFor(field);
  const reused = customFields.find(custom => custom.label === reuseLabel);
  const unanswered = field.match?.isCustom && customFields.find(custom => custom.label === field.match.name);
  if (reused) {
    reused.label += `, ${label}`; // remember this form's wording for next time
  } else if (unanswered) {
    unanswered.answer = answer;
  } else {
    customFields.push({ label, answer });
  }
  data.customFields = customFields;
  
  if (selected === CURRENT_PROFILE) stored.userProfile = data;
  await chrome.storage.local.set(stored);
  await updateMatches();
  showStatus('fill-status', `Saved "${label}". Click Fill Form to use it.`, 'success');
}

async function fillForm() {
  if (currentFields.length === 0) {
    showStatus('fill-status', 'Please detect fields first', 'error');
    return;
  }
  
  if (blockedByUnsavedChanges('fill-status')) return;
  
  const data = await updateMatches();
  if (countAnswers(data) === 0) {
    showStatus('fill-status', 'Save your details in My Data first', 'error');
    return;
  }
  
  // Each frame only receives the values its own fields need.
  const valuesByFrame = new Map();
  currentFields.forEach(field => {
    if (!field.match) return;
    if (!field.match.value) {
      field.outcome = 'no-profile-value';
      return;
    }
    if (!valuesByFrame.has(field.frameId)) valuesByFrame.set(field.frameId, { values: {}, places: {} });
    const { values, places } = valuesByFrame.get(field.frameId);
    values[field.key] = field.match.value;
    if (field.match.place) places[field.key] = field.match.place;
  });
  
  // Dropdowns are opened one by one, which can take a few seconds.
  const buttons = document.querySelectorAll('#detect-btn, #fill-btn');
  buttons.forEach(button => { button.disabled = true; });
  document.getElementById('fill-btn').textContent = 'Filling…';
  
  await Promise.all(Array.from(valuesByFrame, async ([frameId, { values, places }]) => {
    let outcomes = {};
    try {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: currentTabId, frameIds: [frameId] },
        func: (values, places) => JobFlow.fillFields(values, places),
        args: [values, places]
      });
      outcomes = result || {};
    } catch (error) {
      // The frame was closed or reloaded since Detect.
      console.warn('JobFlow could not fill a frame:', error);
    }
    currentFields
      .filter(field => field.frameId === frameId && field.key in values)
      .forEach(field => { field.outcome = outcomes[field.key] || 'missing'; });
  }));
  
  buttons.forEach(button => { button.disabled = false; });
  document.getElementById('fill-btn').textContent = 'Fill Form';
  displayFields();
  
  const filled = currentFields.filter(field => field.outcome === 'filled').length;
  if (filled > 0) {
    showStatus('fill-status', `Filled ${filled} of ${currentFields.length} fields. Check them before you submit.`, 'success');
  } else {
    showStatus('fill-status', 'Nothing was filled. See the list below for why.', 'error');
  }
}

document.getElementById('template-select').addEventListener('change', () => {
  if (currentFields.length > 0) updateMatches();
});
document.getElementById('detect-btn').addEventListener('click', detectFields);
document.getElementById('fill-btn').addEventListener('click', fillForm);

// ============ UTILITIES ============
function createElement(tag, className, text = '') {
  const element = document.createElement(tag);
  element.className = className;
  // Page labels and template names are untrusted, so never use innerHTML here.
  element.textContent = text;
  return element;
}

function createNote(text) {
  return createElement('p', 'note', text);
}

const statusTimers = {};

function showStatus(elementId, message, type) {
  const element = document.getElementById(elementId);
  element.textContent = message;
  element.className = `status show ${type}`;
  
  clearTimeout(statusTimers[elementId]);
  statusTimers[elementId] = setTimeout(() => {
    element.classList.remove('show');
  }, 5000);
}

// Load initial data
loadEditor();
loadTemplatesForFill();
