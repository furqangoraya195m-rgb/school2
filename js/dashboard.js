window.renderDashboard=async function(){
 const counts=await Promise.all(["teachers","students","subjects","planner","teacherAttendance","studentAttendance","monthlyTests","examResults"].map(s=>SchoolDB.all(s)));
 const [teachers,students,subjects,planner,ta,sa,tests,exams]=counts;
 const cards=[["Total Teachers",teachers.length,"Registered staff"],["Total Students",students.length,"Active student records"],["Subjects",subjects.length,"Subjects configured"],["Lesson Plans",planner.length,"Plans recorded"]];
 const stats=cards.map(c=>`<div class="stat-card"><div class="stat-label">${c[0]}</div><div class="stat-value">${c[1]}</div><div class="stat-note">${c[2]}</div></div>`).join("");
 const pct=(arr)=>arr.length?Math.round(arr.filter(x=>x.status==="Present").length/arr.length*100):0;
 return `<div class="grid stats-grid">${stats}</div>
 <div class="panel"><div class="panel-head"><h2>Attendance Overview</h2><span class="muted">All saved attendance records</span></div>
 <div class="report-cards"><div class="report-card"><span class="muted">Teacher attendance</span><strong>${pct(ta)}%</strong><span class="muted">${ta.length} records</span></div><div class="report-card"><span class="muted">Student attendance</span><strong>${pct(sa)}%</strong><span class="muted">${sa.length} records</span></div><div class="report-card"><span class="muted">Monthly test entries</span><strong>${tests.length}</strong><span class="muted">Result records</span></div></div></div>
 <div class="panel"><div class="panel-head"><h2>System Notes</h2></div><div class="notice">This application stores records locally in this browser using IndexedDB. Use Export Backup regularly. Data does not automatically move to another computer or browser until cloud sync is configured.</div></div>`;
};