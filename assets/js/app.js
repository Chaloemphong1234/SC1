const LS_KEY = "smart_college_insight_vfinal";

const state = {
  data: { borrow: [], attendance: [], satisfaction: [], complaints: [] },
  session: { role: null, student_id: null },
  charts: {}
};

const $  = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

/* ---------------- Local storage ---------------- */
function saveLocal(){
  localStorage.setItem(LS_KEY, JSON.stringify({ session: state.session }));
}
function loadLocal(){
  const raw = localStorage.getItem(LS_KEY);
  if(!raw) return;
  try{
    const p = JSON.parse(raw);
    if(p?.session) state.session = p.session;
  }catch(e){}
}

/* ---------------- Utils ---------------- */
function safeStr(v){ return (v ?? "").toString().trim(); }
function parseNumberLoose(v){
  const s = safeStr(v);
  const m = s.match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : 0;
}
function countBy(arr, keyFn){
  const m = {};
  arr.forEach(x => {
    const k = keyFn(x) ?? "ไม่ระบุ";
    m[k] = (m[k] || 0) + 1;
  });
  return m;
}
function topEntries(map, n=10){
  return Object.entries(map).sort((a,b)=>b[1]-a[1]).slice(0,n);
}

/* พยายามอ่าน student_id จากหลายชื่อคอลัมน์ */
function getStudentIdFromRow(row){
  if(!row) return "";
  const preferred = [
    "student_id","studentId","รหัสนักเรียน","ไอดีนักเรียน","รหัส","ID","id"
  ];
  for(const k of preferred){
    if(k in row){
      const v = safeStr(row[k]);
      if(v) return v;
    }
  }
  for(const key of Object.keys(row)){
    if(/student/i.test(key) || /id/i.test(key) || key.includes("ไอดี")){
      const v = safeStr(row[key]);
      if(v) return v;
    }
  }
  return "";
}

/* ---------------- Toast ---------------- */
let toastTimer = null;
function showToast(message){
  const el = $("#toast");
  if(!el) return;
  el.textContent = message;
  el.classList.add("toast-visible");
  if(toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("toast-visible"), 2400);
}

/* ---------------- Chart helpers ---------------- */
function destroyChart(key){
  if(state.charts[key]){
    state.charts[key].destroy();
    delete state.charts[key];
  }
}
function makeBar(canvasSel, key, labels, values){
  const el = $(canvasSel);
  if(!el) return;
  destroyChart(key);

  state.charts[key] = new Chart(el, {
    type: "bar",
    data: {
      labels: labels.length ? labels : ["-"],
      datasets: [{ data: values.length ? values : [0] }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { y: { beginAtZero: true } },
      plugins: { legend: { display: false } }
    }
  });
}
function makeDoughnut(canvasSel, key, labels, values){
  const el = $(canvasSel);
  if(!el) return;
  destroyChart(key);

  state.charts[key] = new Chart(el, {
    type: "doughnut",
    data: {
      labels: labels.length ? labels : ["-"],
      datasets: [{ data: values.length ? values : [0] }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" } }
    }
  });
}

/* ---------------- Data loader (with fallback paths) ---------------- */
async function loadJSON(path){
  const res = await fetch(path, { cache:"no-store" });
  if(!res.ok) throw new Error(`LOAD_FAIL:${path}`);
  return await res.json();
}

async function loadAllData(){
  const bases = [
    "./data/data",        // ✅ โครงสร้างของคุณ
    "./assets/data",      // เผื่อเคยย้าย
    "./assets/data/data"  // เผื่อซ้อน
  ];

  const files = ["borrow.json","attendance.json","satisfaction.json","complaints.json"];

  for(const base of bases){
    try{
      const [borrow, attendance, satisfaction, complaints] = await Promise.all([
        loadJSON(`${base}/${files[0]}`),
        loadJSON(`${base}/${files[1]}`),
        loadJSON(`${base}/${files[2]}`),
        loadJSON(`${base}/${files[3]}`)
      ]);

      state.data.borrow = borrow || [];
      state.data.attendance = attendance || [];
      state.data.satisfaction = satisfaction || [];
      state.data.complaints = complaints || [];

      console.log("Loaded JSON from:", base);
      return;
    }catch(err){
      // ลองพาธถัดไป
    }
  }

  // ถ้าไม่เจอจริง ๆ
  state.data.borrow = [];
  state.data.attendance = [];
  state.data.satisfaction = [];
  state.data.complaints = [];
  console.warn("JSON not found in known paths.");
}

/* ---------------- Role / Access ---------------- */
const STUDENT_PAGES = new Set(["student-attendance","student-borrow"]);
const ADMIN_PAGES = new Set([
  "admin-overview","admin-borrow","admin-attendance",
  "admin-satisfaction","admin-complaints","admin-combined"
]);

function canAccess(page){
  if(page === "login" || page === "credits") return true;
  if(STUDENT_PAGES.has(page)) return state.session.role === "student";
  if(ADMIN_PAGES.has(page)) return state.session.role === "admin";
  return false;
}

function setWhoAmI(){
  const pill = $("#whoamiPill");
  const btnLogout = $("#btnLogout");
  const btnGoLogin = $("#btnGoLogin");
  const btnExport = $("#btnExportPDF");

  if(state.session.role === "student"){
    pill.textContent = `Student: ${state.session.student_id || "-"}`;
    btnLogout.classList.remove("hidden");
    btnGoLogin.classList.add("hidden");
    btnExport.classList.remove("hidden");
  }else if(state.session.role === "admin"){
    pill.textContent = "Teacher/Admin";
    btnLogout.classList.remove("hidden");
    btnGoLogin.classList.add("hidden");
    btnExport.classList.remove("hidden");
  }else{
    pill.textContent = "Guest";
    btnLogout.classList.add("hidden");
    btnGoLogin.classList.remove("hidden");
    btnExport.classList.add("hidden");
  }
}

/* ---------------- Auth ---------------- */
function loginStudent(){
  const sid = safeStr($("#loginStudentId")?.value);
  if(!sid){ alert("กรุณากรอกรหัส/ไอดีนักเรียน"); return; }

  state.session.role = "student";
  state.session.student_id = sid;
  saveLocal();

  renderAll();
  gotoPage("student-attendance");
  showToast(`เข้าสู่ระบบโหมดนักเรียนแล้ว (ID: ${sid})`);
}

function loginAdmin(){
  const pass = safeStr($("#loginAdminPass")?.value);
  if(pass !== "admin123"){ alert("รหัสผ่านเดโมไม่ถูกต้อง"); return; }

  state.session.role = "admin";
  state.session.student_id = null;
  saveLocal();

  renderAll();
  gotoPage("admin-overview");
  showToast("เข้าสู่ระบบโหมดครู/แอดมินแล้ว");
}

function logout(){
  state.session.role = null;
  state.session.student_id = null;
  saveLocal();
  renderAll();
  gotoPage("login");
  showToast("ออกจากระบบแล้ว");
}

/* ---------------- Navigation ---------------- */
function gotoPage(page){
  if(!canAccess(page)) page = "login";

  $$(".page").forEach(p => p.classList.add("hidden"));
  document.querySelector(`.page[data-page="${page}"]`)?.classList.remove("hidden");

  $$("#navMain .nav-btn").forEach(b => b.classList.remove("active"));
  document.querySelector(`#navMain .nav-btn[data-page="${page}"]`)?.classList.add("active");
}

/* =========================================================
   ADMIN DASHBOARDS
========================================================= */

function renderAdminOverview(){
  $("#kpiBorrowRows").textContent = state.data.borrow.length;
  $("#kpiAttRows").textContent = state.data.attendance.length;
  $("#kpiSatRows").textContent = state.data.satisfaction.length;
  $("#kpiComRows").textContent = state.data.complaints.length;
}

/* ---------- Borrow ---------- */
function renderBorrowDash(){
  const rows = state.data.borrow;

  $("#kpiBorrowAll").textContent = rows.length;

  const statusMap = countBy(rows, r => safeStr(r["สถานะการคืน"]) || "ไม่ระบุสถานะ");
  $("#kpiBorrowLost").textContent = statusMap["สูญหาย"] || statusMap["LOST"] || 0;
  $("#kpiBorrowLate").textContent = statusMap["คืนล่าช้า"] || statusMap["LATE"] || 0;

  const itemMap = countBy(rows, r => safeStr(r["อุปกรณ์ที่ยืม"]) || "ไม่ระบุ");
  const topItems = topEntries(itemMap, 10);

  makeBar("#chartBorrowItems", "borrow_items",
    topItems.slice(0,6).map(x=>x[0]),
    topItems.slice(0,6).map(x=>x[1])
  );

  const tbItems = $("#tbBorrowTopItems");
  tbItems.innerHTML = topItems.length
    ? topItems.map((x,i)=>`<tr><td>${i+1}</td><td><b>${x[0]}</b></td><td>${x[1]}</td></tr>`).join("")
    : `<tr><td colspan="3" class="muted">ยังไม่มีข้อมูล</td></tr>`;

  const statusEntries = topEntries(statusMap, 10);
  makeDoughnut("#chartBorrowStatus", "borrow_status",
    statusEntries.map(x=>x[0]),
    statusEntries.map(x=>x[1])
  );

  const tbSt = $("#tbBorrowStatusSum");
  tbSt.innerHTML = statusEntries.length
    ? statusEntries.map((x,i)=>`<tr><td>${i+1}</td><td><b>${x[0]}</b></td><td>${x[1]}</td></tr>`).join("")
    : `<tr><td colspan="3" class="muted">ยังไม่มีข้อมูล</td></tr>`;

  const deptMap = countBy(rows, r => safeStr(r["แผนก"]) || safeStr(r["แผนก/สาขาที่ทำการยืม"]) || "ไม่ระบุ");
  const topDept = topEntries(deptMap, 10);

  makeBar("#chartBorrowDept", "borrow_dept",
    topDept.slice(0,8).map(x=>x[0]),
    topDept.slice(0,8).map(x=>x[1])
  );

  const tbDept = $("#tbBorrowTopDept");
  tbDept.innerHTML = topDept.length
    ? topDept.map((x,i)=>`<tr><td>${i+1}</td><td><b>${x[0]}</b></td><td>${x[1]}</td></tr>`).join("")
    : `<tr><td colspan="3" class="muted">ยังไม่มีข้อมูล</td></tr>`;
}

/* ---------- Attendance ---------- */
function renderAttendanceDash(){
  const rows = state.data.attendance;

  $("#kpiAttAll").textContent = rows.length;

  const statusMap = countBy(rows, r => safeStr(r["สถานะการเข้าเรียน/เช็กชื่อ"]) || "ไม่ระบุสถานะ");
  $("#kpiAttAbsent").textContent = statusMap["ขาดเรียน"] || 0;
  $("#kpiAttLate").textContent = statusMap["มาสาย"] || 0;

  const statusEntries = topEntries(statusMap, 10);
  makeDoughnut("#chartAttStatus", "att_status",
    statusEntries.map(x=>x[0]),
    statusEntries.map(x=>x[1])
  );

  const tbSt = $("#tbAttStatusSum");
  tbSt.innerHTML = statusEntries.length
    ? statusEntries.map((x,i)=>`<tr><td>${i+1}</td><td><b>${x[0]}</b></td><td>${x[1]}</td></tr>`).join("")
    : `<tr><td colspan="3" class="muted">ยังไม่มีข้อมูล</td></tr>`;

  const riskDept = {};
  rows.forEach(r => {
    const dept = safeStr(r["แผนก"]) || "ไม่ระบุ";
    const st = safeStr(r["สถานะการเข้าเรียน/เช็กชื่อ"]);
    if(st === "ขาดเรียน" || st === "มาสาย"){
      riskDept[dept] = (riskDept[dept] || 0) + 1;
    }
  });

  const riskTop = topEntries(riskDept, 10);
  makeBar("#chartAttDeptRisk", "att_dept_risk",
    riskTop.slice(0,8).map(x=>x[0]),
    riskTop.slice(0,8).map(x=>x[1])
  );

  const tbR = $("#tbAttDeptRiskTop");
  tbR.innerHTML = riskTop.length
    ? riskTop.map((x,i)=>`<tr><td>${i+1}</td><td><b>${x[0]}</b></td><td>${x[1]}</td></tr>`).join("")
    : `<tr><td colspan="3" class="muted">ยังไม่มีข้อมูล</td></tr>`;
}

/* ---------- Satisfaction ---------- */
function renderSatisfactionDash(){
  const rows = state.data.satisfaction;

  $("#kpiSatAll").textContent = rows.length;

  const scores = rows.map(r => parseNumberLoose(r["คะแนนความพึงพอใจ"])).filter(x => x > 0);
  const avg = scores.length ? (scores.reduce((a,b)=>a+b,0) / scores.length) : 0;
  $("#kpiSatAvg").textContent = avg ? avg.toFixed(2) : "0";

  const commentMap = countBy(rows, r => safeStr(r["ความคิดเห็น"]) || "ไม่ระบุ");
  const topComment = topEntries(commentMap, 1)[0]?.[0] || "-";
  $("#kpiSatTopIssue").textContent = topComment;

  const deptAgg = {};
  rows.forEach(r => {
    const dept = safeStr(r["แผนก"]) || "ไม่ระบุ";
    const sc = parseNumberLoose(r["คะแนนความพึงพอใจ"]);
    if(!deptAgg[dept]) deptAgg[dept] = { sum:0, n:0 };
    if(sc > 0){ deptAgg[dept].sum += sc; deptAgg[dept].n += 1; }
  });

  const deptAvgArr = Object.entries(deptAgg)
    .map(([d,o]) => [d, o.n ? o.sum/o.n : 0])
    .sort((a,b)=>b[1]-a[1])
    .slice(0,10);

  makeBar("#chartSatDeptAvg", "sat_dept_avg",
    deptAvgArr.slice(0,6).map(x=>x[0]),
    deptAvgArr.slice(0,6).map(x=>Number(x[1].toFixed(2)))
  );

  const tbDA = $("#tbSatDeptAvgTop");
  tbDA.innerHTML = deptAvgArr.length
    ? deptAvgArr.map((x,i)=>`<tr><td>${i+1}</td><td><b>${x[0]}</b></td><td>${Number(x[1]).toFixed(2)}</td></tr>`).join("")
    : `<tr><td colspan="3" class="muted">ยังไม่มีข้อมูล</td></tr>`;

  const commentTop10 = topEntries(commentMap, 10);

  makeBar("#chartSatComments", "sat_comments",
    commentTop10.slice(0,6).map(x=>x[0]),
    commentTop10.slice(0,6).map(x=>x[1])
  );

  const tbCT = $("#tbSatCommentTop");
  tbCT.innerHTML = commentTop10.length
    ? commentTop10.map((x,i)=>`<tr><td>${i+1}</td><td><b>${x[0]}</b></td><td>${x[1]}</td></tr>`).join("")
    : `<tr><td colspan="3" class="muted">ยังไม่มีข้อมูล</td></tr>`;
}

/* ---------- Complaints ---------- */
function renderComplaintsDash(){
  const rows = state.data.complaints;

  $("#kpiComAll").textContent = rows.length;

  const statusMap = countBy(rows, r => safeStr(r["สถานะ"]) || "ไม่ระบุ");
  $("#kpiComOpen").textContent = statusMap["เปิดเคส"] || 0;
  $("#kpiComClosed").textContent = statusMap["ปิดเคสแล้ว"] || 0;

  const statusEntries = topEntries(statusMap, 10);
  makeDoughnut("#chartComStatus", "com_status",
    statusEntries.map(x=>x[0]),
    statusEntries.map(x=>x[1])
  );

  const tbSS = $("#tbComStatusSum");
  tbSS.innerHTML = statusEntries.length
    ? statusEntries.map((x,i)=>`<tr><td>${i+1}</td><td><b>${x[0]}</b></td><td>${x[1]}</td></tr>`).join("")
    : `<tr><td colspan="3" class="muted">ยังไม่มีข้อมูล</td></tr>`;

  const probMap = countBy(rows, r => safeStr(r["ปัญหา"]) || "ไม่ระบุ");
  const probTop = topEntries(probMap, 10);

  makeBar("#chartComProblem", "com_problem",
    probTop.slice(0,6).map(x=>x[0]),
    probTop.slice(0,6).map(x=>x[1])
  );

  const tbPT = $("#tbComProblemTop");
  tbPT.innerHTML = probTop.length
    ? probTop.map((x,i)=>`<tr><td>${i+1}</td><td><b>${x[0]}</b></td><td>${x[1]}</td></tr>`).join("")
    : `<tr><td colspan="3" class="muted">ยังไม่มีข้อมูล</td></tr>`;

  const deptMap = countBy(rows, r => safeStr(r["แผนก"]) || "ไม่ระบุ");
  const deptTop = topEntries(deptMap, 10);

  makeBar("#chartComDept", "com_dept",
    deptTop.slice(0,8).map(x=>x[0]),
    deptTop.slice(0,8).map(x=>x[1])
  );

  const tbDT = $("#tbComDeptTop");
  tbDT.innerHTML = deptTop.length
    ? deptTop.map((x,i)=>`<tr><td>${i+1}</td><td><b>${x[0]}</b></td><td>${x[1]}</td></tr>`).join("")
    : `<tr><td colspan="3" class="muted">ยังไม่มีข้อมูล</td></tr>`;
}

/* ---------- Admin Combined ---------- */
function renderCombinedDash(){
  const b = state.data.borrow;
  const a = state.data.attendance;
  const s = state.data.satisfaction;
  const c = state.data.complaints;

  $("#kpiC_Borrow").textContent = b.length;
  $("#kpiC_Att").textContent = a.length;
  $("#kpiC_Com").textContent = c.length;

  const scores = s.map(r => parseNumberLoose(r["คะแนนความพึงพอใจ"])).filter(x => x > 0);
  const avg = scores.length ? (scores.reduce((x,y)=>x+y,0) / scores.length) : 0;
  $("#kpiC_SatAvg").textContent = avg ? avg.toFixed(2) : "0";

  const itemMap = countBy(b, r => safeStr(r["อุปกรณ์ที่ยืม"]) || "ไม่ระบุ");
  const topItems = topEntries(itemMap, 6);
  makeBar("#chartC_BorrowItems", "c_borrow_items",
    topItems.map(x=>x[0]),
    topItems.map(x=>x[1])
  );

  const attStatusMap = countBy(a, r => safeStr(r["สถานะการเข้าเรียน/เช็กชื่อ"]) || "ไม่ระบุ");
  const attStatus = topEntries(attStatusMap, 6);
  makeDoughnut("#chartC_AttStatus", "c_att_status",
    attStatus.map(x=>x[0]),
    attStatus.map(x=>x[1])
  );

  const deptAgg = {};
  s.forEach(r => {
    const dept = safeStr(r["แผนก"]) || "ไม่ระบุ";
    const sc = parseNumberLoose(r["คะแนนความพึงพอใจ"]);
    if(!deptAgg[dept]) deptAgg[dept] = { sum:0, n:0 };
    if(sc > 0){ deptAgg[dept].sum += sc; deptAgg[dept].n += 1; }
  });
  const deptAvgArr = Object.entries(deptAgg)
    .map(([d,o]) => [d, o.n ? o.sum/o.n : 0])
    .sort((a,b)=>b[1]-a[1])
    .slice(0,6);

  makeBar("#chartC_SatDept", "c_sat_dept",
    deptAvgArr.map(x=>x[0]),
    deptAvgArr.map(x=>Number(x[1].toFixed(2)))
  );

  const probMap = countBy(c, r => safeStr(r["ปัญหา"]) || "ไม่ระบุ");
  const topProb = topEntries(probMap, 6);

  makeBar("#chartC_ComProblems", "c_com_prob",
    topProb.map(x=>x[0]),
    topProb.map(x=>x[1])
  );
}

/* =========================================================
   STUDENT PAGES
========================================================= */

function renderStudentAttendance(){
  const sid = state.session.student_id;
  const rows = state.data.attendance.filter(r => {
    const id = getStudentIdFromRow(r);
    return id && id === sid;
  });

  $("#studentHelloAtt").textContent = rows.length
    ? `รหัสนักเรียน ${sid} · พบข้อมูล ${rows.length} รายการ`
    : `รหัสนักเรียน ${sid} · ยังไม่พบข้อมูลของรหัสนี้ใน attendance.json`;

  $("#kpiMyAttAll").textContent = rows.length;

  const stMap = countBy(rows, r => safeStr(r["สถานะการเข้าเรียน/เช็กชื่อ"]) || "ไม่ระบุ");
  $("#kpiMyAttPresent").textContent = stMap["มาเรียน"] || 0;
  $("#kpiMyAttRisk").textContent   = (stMap["ขาดเรียน"] || 0) + (stMap["มาสาย"] || 0);

  const stEntries = topEntries(stMap, 10);
  makeDoughnut("#chartMyAttStatus", "my_att_status",
    stEntries.map(x=>x[0]),
    stEntries.map(x=>x[1])
  );

  const tb = $("#tbMyAttendance");
  tb.innerHTML = rows.length
    ? rows.slice(0, 300).map(r => `
      <tr>
        <td>${safeStr(r["วันที่"]) || "-"}</td>
        <td>${safeStr(r["เวลา"]) || "-"}</td>
        <td>${safeStr(r["แผนก"]) || "-"}</td>
        <td><b>${safeStr(r["สถานะการเข้าเรียน/เช็กชื่อ"]) || "-"}</b></td>
      </tr>
    `).join("")
    : `<tr><td colspan="4" class="muted">ไม่พบข้อมูล</td></tr>`;
}

function renderStudentBorrow(){
  const sid = state.session.student_id;
  const rows = state.data.borrow.filter(r => {
    const id = getStudentIdFromRow(r);
    return id && id === sid;
  });

  $("#studentHelloBorrow").textContent = rows.length
    ? `รหัสนักเรียน ${sid} · พบรายการยืม ${rows.length} รายการ`
    : `รหัสนักเรียน ${sid} · ถ้า borrow.json ไม่มีคอลัมน์รหัสนักเรียน ระบบจะยังกรองรายบุคคลไม่ได้`;

  $("#kpiMyBorrowAll").textContent = rows.length;

  const stMap = countBy(rows, r => safeStr(r["สถานะการคืน"]) || "ไม่ระบุสถานะ");
  const notReturn = (stMap["ยังไม่คืน"] || 0) + (stMap["NOT RETURNED"] || 0);
  $("#kpiMyBorrowNotReturn").textContent = notReturn;

  const risk = (stMap["คืนล่าช้า"] || 0) + (stMap["LATE"] || 0) +
               (stMap["สูญหาย"] || 0) + (stMap["LOST"] || 0);
  $("#kpiMyBorrowRisk").textContent = risk;

  const stEntries = topEntries(stMap, 10);
  makeDoughnut("#chartMyBorrowStatus", "my_borrow_status",
    stEntries.map(x=>x[0]),
    stEntries.map(x=>x[1])
  );

  const tb = $("#tbMyBorrow");
  tb.innerHTML = rows.length
    ? rows.slice(0, 300).map(r => `
      <tr>
        <td>${safeStr(r["อุปกรณ์ที่ยืม"]) || "-"}</td>
        <td>${safeStr(r["แผนก"]) || safeStr(r["แผนก/สาขาที่ทำการยืม"]) || "-"}</td>
        <td>${safeStr(r["จำนวนที่ยืม"]) || "-"}</td>
        <td><b>${safeStr(r["สถานะการคืน"]) || "-"}</b></td>
      </tr>
    `).join("")
    : `<tr><td colspan="4" class="muted">ไม่พบข้อมูล</td></tr>`;
}

/* ---------------- Render all ---------------- */
function renderAll(){
  setWhoAmI();

  // Admin
  renderAdminOverview();
  renderBorrowDash();
  renderAttendanceDash();
  renderSatisfactionDash();
  renderComplaintsDash();
  renderCombinedDash();

  // Student
  if(state.session.role === "student"){
    renderStudentAttendance();
    renderStudentBorrow();
  }
}

/* ---------------- Export PDF ---------------- */
async function exportCurrentPage(){
  const page = $$(".page").find(p => !p.classList.contains("hidden"));
  if(!page) return;

  showToast("กำลังสร้าง PDF...");

  // เพิ่มคลาสสำหรับโหมดถ่ายภาพ (ลดเงา/ทำพื้นหลังนิ่ง)
  document.body.classList.add("print-mode");

  const canvas = await html2canvas(page, {
    scale: 2,
    useCORS: true,
    backgroundColor: "#ffffff"
  });

  const imgData = canvas.toDataURL("image/png");

  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF("p", "mm", "a4");

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 10;

  const imgWidth = pageWidth - margin * 2;
  const imgHeight = canvas.height * imgWidth / canvas.width;

  let y = margin;
  let remaining = imgHeight;

  // หน้าแรก
  pdf.addImage(imgData, "PNG", margin, y, imgWidth, imgHeight);
  remaining -= (pageHeight - margin * 2);

  // ถ้ายาวเกิน 1 หน้า
  while(remaining > 0){
    pdf.addPage();
    y = margin - (imgHeight - remaining);
    pdf.addImage(imgData, "PNG", margin, y, imgWidth, imgHeight);
    remaining -= (pageHeight - margin * 2);
  }

  pdf.save("Smart-College-Insight.pdf");

  document.body.classList.remove("print-mode");
  showToast("Export PDF สำเร็จ!");
}

/* ---------------- Events ---------------- */
function bindEvents(){
  $("#navMain")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".nav-btn");
    if(!btn) return;
    gotoPage(btn.dataset.page);
  });

  $("#btnGoLogin")?.addEventListener("click", () => gotoPage("login"));
  $("#btnLogout")?.addEventListener("click", logout);

  $("#btnLoginStudent")?.addEventListener("click", loginStudent);
  $("#btnLoginAdmin")?.addEventListener("click", loginAdmin);

  $("#btnExportPDF")?.addEventListener("click", exportCurrentPage);
}

/* ---------------- Init ---------------- */
(async function init(){
  loadLocal();
  bindEvents();

  await loadAllData();
  renderAll();

  if(state.session.role === "student"){
    gotoPage("student-attendance");
  }else if(state.session.role === "admin"){
    gotoPage("admin-overview");
  }else{
    gotoPage("login");
  }
})();
