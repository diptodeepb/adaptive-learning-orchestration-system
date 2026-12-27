try {
  if (localStorage.getItem('alo_theme') === 'dark') {
    document.documentElement.classList.add('dark');
  }
} catch {
  // Ignore storage access errors in privacy-restricted contexts
}
