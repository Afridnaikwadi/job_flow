DRIVE_POPUP = """async () => {
  const waitFor = async check => {
    for (let i = 0; i < 100; i++) {
      const value = check();
      if (value) return value;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('timed out: ' + check);
  };
  const popup = await waitFor(() => chrome.extension.getViews({ type: 'popup' })[0]);
  const find = selector => popup.document.querySelector(selector);
  await waitFor(() => find('#template-select option'));
  find('#detect-btn').click();
  await waitFor(() => find('.field-item'));
  find('#fill-btn').click();
  await waitFor(() => find('#fill-status').textContent.includes('illed'));
  return find('#fill-status').textContent;
}"""


def test_real_toolbar_popup(jobflow):
    """No stand-ins: the actual toolbar popup finds and fills the active tab."""
    page = jobflow.open_page("injection.html")
    # Playwright can't see toolbar popups, but another extension page can reach into one.
    helper = jobflow.context.new_page()
    helper.goto(jobflow.extension_url + "/popup.html")
    page.bring_to_front()
    jobflow.worker.evaluate("chrome.action.openPopup()")
    assert helper.evaluate(DRIVE_POPUP).startswith("Filled 1 of 1")
    assert page.input_value("#x") == "asha@example.test"
