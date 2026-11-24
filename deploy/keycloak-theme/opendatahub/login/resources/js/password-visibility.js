document.querySelectorAll('[data-password-toggle]').forEach((button) => {
  button.addEventListener('click', () => {
    const input = document.getElementById(button.getAttribute('aria-controls'))
    const reveal = input.type === 'password'
    input.type = reveal ? 'text' : 'password'
    button.dataset.revealed = String(reveal)
    button.setAttribute(
      'aria-label',
      reveal ? button.dataset.labelHide : button.dataset.labelShow,
    )
  })
})
