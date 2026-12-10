// Open the existing conversation with an optional draft; never auto-send it.
document.addEventListener('click', event => {
  const action = event.target.closest('[data-chat], [data-message], [data-account]');
  if (!action) return;
  window.dispatchEvent(new CustomEvent('open-support', {
    detail: { account: action.dataset.account, message: action.dataset.message }
  }));
});
