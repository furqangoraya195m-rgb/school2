
(function () {
  'use strict';

  let authenticated = false;

  const loginScreen = document.getElementById('loginScreen');
  const appShell = document.getElementById('appShell');
  const loginForm = document.getElementById('loginForm');
  const loginError = document.getElementById('loginError');
  const loginSubmit = document.getElementById('loginSubmit');

  function showLogin(message) {
    authenticated = false;
    appShell.hidden = true;
    loginScreen.hidden = false;
    loginForm.reset();
    loginError.textContent = message || '';

    setTimeout(function () {
      document.getElementById('loginUsername').focus();
    }, 50);
  }

  async function startApplication() {
    await SchoolDB.ready();

    const status = document.getElementById('dbStatus');
    if (status) {
      status.textContent = 'Offline database ready';
    }

    await navigate(location.hash.slice(1) || 'dashboard');

    authenticated = true;
    loginScreen.hidden = true;
    appShell.hidden = false;
  }

  loginForm.addEventListener('submit', async function (event) {
    event.preventDefault();

    const username = document.getElementById('loginUsername').value.trim();
    const pin = document.getElementById('loginPin').value;

    loginSubmit.disabled = true;
    loginSubmit.textContent = 'VERIFYING...';
    loginError.textContent = '';

    try {
      if (!window.SchoolCloudSync ||
          typeof SchoolCloudSync.authenticate !== 'function') {
        throw new Error('Cloud login service is not loaded. Check cloud-sync.js.');
      }

      await SchoolCloudSync.authenticate(username, pin);

      loginSubmit.textContent = 'LOADING...';

      await startApplication();

    } catch (err) {
      console.error('School login/startup failed:', err);

      showLogin(
        'Login/Application error: ' +
        (err && err.message ? err.message : String(err))
      );

      document.getElementById('loginPin').select();

    } finally {
      loginSubmit.disabled = false;
      loginSubmit.textContent = 'LOGIN';
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', function () {
    showLogin();
  });

  const pages = {
    dashboard: {
      title: 'Dashboard',
      render: renderDashboard
    },

    teachers: {
      title: 'Teacher Hiring',
      render: renderTeachers,
      init: function () {
        return initTeachers();
      }
    },

    students: {
      title: 'Student Admission / Update',
      render: renderStudents,
      init: function () {
        return initStudents();
      }
    },

    subjects: {
      title: 'Add Subjects',
      render: renderSubjects,
      init: function () {
        return initAcademics('subjects');
      }
    },

    planner: {
      title: 'Lesson Planner',
      render: renderPlanner,
      init: function () {
        return initAcademics('planner');
      }
    },

    'teacher-attendance': {
      title: 'Teachers Attendance',
      render: function () {
        return renderAttendance('teacher-attendance');
      },
      init: function () {
        return initAttendance('teacher-attendance');
      }
    },

    'student-attendance': {
      title: 'Students Attendance',
      render: function () {
        return renderAttendance('student-attendance');
      },
      init: function () {
        return initAttendance('student-attendance');
      }
    },

    'monthly-tests': {
      title: 'Monthly Tests',
      render: renderMonthlyTests,
      init: function () {
        return initExams('monthly-tests');
      }
    },

    'exam-results': {
      title: 'Term / Annual Results',
      render: renderExamResults,
      init: function () {
        return initExams('exam-results');
      }
    },

    reports: {
      title: 'Attendance Reports',
      render: renderReports,
      init: initReports
    },

    'result-cards': {
      title: 'Result Cards',
      render: renderResultCards,
      init: initResultCards
    }
  };

  async function navigate(name) {
    const pageName = pages[name] ? name : 'dashboard';
    const page = pages[pageName];

    document.querySelectorAll('.nav-link').forEach(function (button) {
      button.classList.toggle(
        'active',
        button.dataset.page === pageName
      );
    });

    SMS.$('#pageTitle').textContent = page.title;

    SMS.$('#pageContent').innerHTML = await page.render();

    if (page.init) {
      await page.init();
    }

    history.replaceState(null, '', '#' + pageName);

    document.querySelector('.sidebar').classList.remove('open');
  }

  SMS.navigate = navigate;

  document.querySelectorAll('.nav-link').forEach(function (button) {
    button.addEventListener('click', function () {
      navigate(button.dataset.page).catch(function (err) {
        console.error('Page navigation error:', err);
        SMS.toast('Page error: ' + err.message);
      });
    });
  });

  SMS.$('#menuToggle').onclick = function () {
    SMS.$('#sidebar').classList.toggle('open');
  };

  SMS.$('#backupBtn').onclick = async function () {
    try {
      const data = await SchoolDB.exportAll();

      const blob = new Blob(
        [JSON.stringify(data, null, 2)],
        { type: 'application/json' }
      );

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');

      a.href = url;
      a.download = 'school-management-backup-' +
        SMS.dateToday() + '.json';

      a.click();

      URL.revokeObjectURL(url);

      SMS.toast('Backup exported');

    } catch (err) {
      SMS.toast('Backup failed: ' + err.message);
    }
  };

  const uploadBtn = SMS.$('#cloudUploadBtn');
  const downloadBtn = SMS.$('#cloudDownloadBtn');

  if (uploadBtn) {
    uploadBtn.onclick = async function () {
      if (!confirm('Upload local school records to Google Sheets?')) {
        return;
      }

      uploadBtn.disabled = true;

      try {
        const count = await SchoolCloudSync.uploadAll();

        SMS.toast(
          'Upload requests sent. Records submitted: ' +
          count +
          '. Verify Google Sheet / Apps Script Executions.'
        );

      } catch (err) {
        SMS.toast('Upload failed: ' + err.message);

      } finally {
        uploadBtn.disabled = false;
      }
    };
  }

  if (downloadBtn) {
    downloadBtn.onclick = async function () {
      if (!confirm(
        'Download Google Sheets records into this device? ' +
        'Matching IDs may be updated.'
      )) {
        return;
      }

      downloadBtn.disabled = true;

      try {
        const count = await SchoolCloudSync.downloadAll();

        SMS.toast('Download complete. Records received: ' + count);

        await navigate(location.hash.slice(1) || 'dashboard');

      } catch (err) {
        SMS.toast('Download failed: ' + err.message);

      } finally {
        downloadBtn.disabled = false;
      }
    };
  }

  SMS.$('#restoreInput').onchange = async function (event) {
    const file = event.target.files[0];

    if (!file) {
      return;
    }

    try {
      const data = JSON.parse(await file.text());

      if (confirm(
        'Import backup? Existing records with matching IDs will be updated.'
      )) {
        await SchoolDB.importAll(data);

        SMS.toast('Backup imported');

        await navigate('dashboard');
      }

    } catch (err) {
      console.error('Backup import error:', err);
      SMS.toast('Invalid backup file or import failed.');

    } finally {
      event.target.value = '';
    }
  };

  showLogin();

})();
