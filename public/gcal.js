// Google sends the person back here after they allow calendar access. Hand the code to the app and go home.
(function () {
  var q = new URLSearchParams(location.search);
  try {
    localStorage.setItem('tachlit/gcal/return', JSON.stringify({ code: q.get('code'), state: q.get('state'), error: q.get('error'), at: Date.now() }));
  } catch (e) {}
  location.replace('/');
})();
