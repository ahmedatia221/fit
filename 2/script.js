/* script.js - Handles modals, localStorage, gated content and admin actions */

/* Utilities */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

/* Data keys */
const USERS_KEY = 'yh_users';
const WORKOUTS_KEY = 'yh_workouts';
const MESSAGES_KEY = 'yh_messages';
const DIETS_KEY = 'yh_diets';

/* Ensure arrays in storage */
function read(key){return JSON.parse(localStorage.getItem(key)||'[]')}
function write(key,val){localStorage.setItem(key,JSON.stringify(val))}
function getCurrentUser(){return JSON.parse(localStorage.getItem('currentUser')||'null')}
function saveUser(user){
  const users=read(USERS_KEY);
  const idx=users.findIndex(u=>u.id===user.id);
  if(idx>=0){users[idx]=user;}else{users.push(user);}
  write(USERS_KEY,users);
  const current = getCurrentUser();
  if(current && current.id===user.id){
    localStorage.setItem('currentUser', JSON.stringify(user));
  }
}

/* Subscription helpers */
function daysBetween(a,b){
  const _a = new Date(a); const _b = new Date(b);
  return Math.ceil((_b - _a) / (1000*60*60*24));
}

function processSubscriptions(){
  const users = read(USERS_KEY);
  const now = new Date();
  let changed = false;
  users.forEach(u=>{
    if(u.subscription && u.subscription.endDate){
      const end = new Date(u.subscription.endDate);
      if(end < now && u.subscription.active){
        u.subscription.active = false;
        changed = true;
      }
    }
  });
  if(changed) write(USERS_KEY, users);
}

function setSubscriptionModal(user){
  // show two preset subscription options and allow activating one
  const presets = [
    {id:'basic', label:'اشتراك شهري', days:30},
    {id:'pro', label:'اشتراك ربع سنوي', days:90}
  ];
  openModal(`
    <h3>تعيين نوع الاشتراك للعميل - ${escapeHTML(user.name)}</h3>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">
      ${presets.map(p=>`
        <div class="card" style="flex:1 1 180px;">
          <strong>${escapeHTML(p.label)}</strong>
          <div>المدة: ${p.days} يوم</div>
          <div style="margin-top:8px"><button class="btn primary sub-preset" data-id="${p.id}">تفعيل</button></div>
        </div>
      `).join('')}
    </div>
    <div style="display:flex;gap:8px;align-items:center">
      <button class="btn ghost" id="cancelSetSub">إغلاق</button>
    </div>
  `);
  // cancel
  $('#cancelSetSub').addEventListener('click', closeModal);
  // handle preset activation
  document.querySelectorAll('.sub-preset').forEach(btn=>{
    btn.addEventListener('click', e=>{
      const id = e.target.dataset.id;
      const preset = presets.find(x=>x.id===id);
      if(!preset) return;
      const start = new Date();
      const end = new Date(start.getTime() + preset.days*24*60*60*1000);
      user.subscription = {type: preset.id, startDate: start.toISOString(), endDate: end.toISOString(), active:true};
      saveUser(user);
      closeModal();
      alert('تم تفعيل الاشتراك: '+preset.label);
      // refresh admin view
      if(location.pathname.endsWith('coach-users.html')) location.reload();
      // if the affected user is the currently logged-in user and on diet page, refresh diet view
      const current = getCurrentUser();
      if(current && current.id === user.id){
        localStorage.setItem('currentUser', JSON.stringify(user));
        if(location.pathname.endsWith('diet.html')){
          try{ renderDietPage(); }catch(e){}
        }
      }
    });
  });
}
function getChatMessages(userId){return read(MESSAGES_KEY).filter(m=>m.type==='chat'&&m.userId===userId).sort((a,b)=>a.id-b.id)}
function sendChatMessage(userId,sender,text){const messages=read(MESSAGES_KEY);messages.push({id:Date.now(),type:'chat',userId,sender,text,createdAt:new Date().toISOString()});write(MESSAGES_KEY,messages)}
function escapeHTML(str){return String(str||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/\'/g,'&#39;')}
let ADMIN_CHAT_USER = null;

/* Modal rendering for signup/login and forms */
function openModal(html){$('#modalContent').innerHTML = html;$('#modalOverlay').classList.remove('hidden')}
function closeModal(){$('#modalOverlay').classList.add('hidden');$('#modalContent').innerHTML=''}

document.addEventListener('click',e=>{
  if(e.target.id==='closeModal') closeModal();
});

/* Signup form (also used by 'ابدأ الآن' hero) */
function showSignup(){
  openModal(`
    <h3>إنشاء حساب جديد</h3>
    <form id="signupForm">
      <input name="name" placeholder="الاسم" required />
      <input name="phone" placeholder="رقم الهاتف" type="tel" required />
      <input name="password" placeholder="كلمة السر" type="password" required />
      <input name="confirmPassword" placeholder="تأكيد كلمة السر" type="password" required />
      <div style="display:flex;gap:8px;margin-top:8px">
        <button class="btn primary" type="submit">إنشاء الحساب</button>
        <button class="btn ghost" type="button" id="cancelSign">إلغاء</button>
      </div>
    </form>
  `);

  $('#cancelSign').addEventListener('click',closeModal);
  $('#signupForm').addEventListener('submit',e=>{
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = fd.get('name').trim();
    const phone = fd.get('phone').trim();
    const password = fd.get('password');
    const confirmPassword = fd.get('confirmPassword');
    if(!name || !phone || !password || !confirmPassword){
      alert('الرجاء ملء جميع الحقول');
      return;
    }
    if(password !== confirmPassword){
      alert('كلمة السر وتأكيدها غير متطابقين');
      return;
    }
    const users = read(USERS_KEY);
    if(users.some(u => u.phone === phone)){
      alert('هذا الرقم مسجل بالفعل، الرجاء تسجيل الدخول');
      return;
    }
    const user = {id:Date.now(),name,phone,password,subscribed:false,createdAt:new Date().toISOString()};
    users.push(user);
    write(USERS_KEY,users);
    localStorage.setItem('currentUser',JSON.stringify(user));
    alert('تم إنشاء الحساب بنجاح');
    closeModal();
    if(location.pathname.endsWith('chat.html')) renderUserChatPage();
  });
}

/* Simple login (choose existing user) */
function showLogin(){
  const users = read(USERS_KEY);
  openModal(`<h3>تسجيل الدخول</h3><div id="loginList"></div>`);
  const list = $('#loginList');
  if(users.length===0){ list.innerHTML = '<p>لا يوجد مستخدمين بعد. الرجاء إنشاء حساب.</p>'; return }
  users.forEach(u=>{
    const el = document.createElement('div');
    el.className='card';
    el.innerHTML = `<strong>${u.name}</strong><div style="margin-top:8px"><button class=\"btn\" data-id=\"${u.id}\">تحديد</button></div>`;
    list.appendChild(el);
  });
  list.addEventListener('click',e=>{
    if(e.target.matches('button')){
      const id = +e.target.dataset.id;
      const u = read(USERS_KEY).find(x=>x.id===id);
      localStorage.setItem('currentUser',JSON.stringify(u));
      alert('تم تسجيل الدخول كمستخدم: '+u.name);
      closeModal();
    }
  });
}

/* Subscription flow: save payment image & message */
function startSubscription(plan){
  openModal(`<h3>اشترك - ${plan}</h3>
    <p>ادفع عبر Vodafone Cash إلى: <strong>0111 222 333</strong></p>
    <input type="file" id="payImg" accept="image/*" />
    <textarea id="payMsg" placeholder="ملاحظة"></textarea>
    <div style="display:flex;gap:8px"><button class="btn primary" id="confirmPay">أرسل</button><button class="btn ghost" id="cancelPay">إلغاء</button></div>
  `);

  $('#cancelPay').addEventListener('click',closeModal);
  $('#confirmPay').addEventListener('click',()=>{
    const f = document.getElementById('payImg').files[0];
    const msg = $('#payMsg').value || '';
    if(!f){alert('اختر صورة الحوالة');return}
    const r = new FileReader();
    r.onload = ()=>{
      const messages = read(MESSAGES_KEY);
      messages.push({id:Date.now(),type:'payment',img:r.result,msg,plan,createdAt:new Date().toISOString(),status:'pending'});
      write(MESSAGES_KEY,messages);
      alert('تم ارسال صورة الحوالة - سيتحقق المدرب');
      closeModal();
    };
    r.readAsDataURL(f);
  });
}

/* Workouts rendering with gate */
function renderWorkouts(){
  const current = JSON.parse(localStorage.getItem('currentUser')||'null');
  const workoutsArea = $('#workoutsArea');
  const msg = $('#subscribeMessage');
  const workouts = read(WORKOUTS_KEY);
  if(!current || !current.subscribed){
    if(workoutsArea) workoutsArea.innerHTML = '';
    if(msg) msg.classList.remove('hidden');
    return;
  }
  if(msg) msg.classList.add('hidden');
  if(workouts.length===0){
    // add placeholders
    const sample = [
      {id:1,name:'تمرين ضغط صدر',desc:'تمرين للصدر',video:'https://www.youtube.com/embed/0b8U3v-J8sA',rounds:4,reps:12},
      {id:2,name:'سكوات',desc:'تمرين للأرجل',video:'https://www.youtube.com/embed/1oed-UmAxFs',rounds:4,reps:10}
    ];
    write(WORKOUTS_KEY,sample);
  }
  const list = read(WORKOUTS_KEY);
  workoutsArea.innerHTML = list.map(w=>`
    <article class="card">
      <h3>${w.name}</h3>
      <p>${w.desc}</p>
      <div class="video"><iframe width="100%" height="250" src="${w.video}" title="video" frameborder="0" allowfullscreen></iframe></div>
      <p>جولات: ${w.rounds} — تكرارات: ${w.reps}</p>
    </article>
  `).join('');
}

function openDietModal(user){
  const plan = user.dietPlan || {};
  openModal(`
    <h3>تعديل الدايت - ${escapeHTML(user.name)}</h3>
    <form id="dietForm">
      <input name="title" placeholder="اسم الخطة" value="${escapeHTML(plan.title||'')}" />
      <input name="calories" placeholder="سعرات يومية" value="${escapeHTML(plan.calories||'')}" />
      <textarea name="breakfast" placeholder="الإفطار">${escapeHTML(plan.breakfast||'')}</textarea>
      <textarea name="lunch" placeholder="الغداء">${escapeHTML(plan.lunch||'')}</textarea>
      <textarea name="dinner" placeholder="العشاء">${escapeHTML(plan.dinner||'')}</textarea>
      <textarea name="snacks" placeholder="الوجبات الخفيفة">${escapeHTML(plan.snacks||'')}</textarea>
      <textarea name="notes" placeholder="ملاحظات إضافية">${escapeHTML(plan.notes||'')}</textarea>
      <div style="display:flex;gap:8px;margin-top:8px">
        <button class="btn primary" type="submit">حفظ خطة الدايت</button>
        <button class="btn ghost" type="button" id="cancelDiet">إلغاء</button>
      </div>
    </form>
  `);
  $('#cancelDiet').addEventListener('click',closeModal);
  $('#dietForm').addEventListener('submit',e=>{
    e.preventDefault();
    const fd = new FormData(e.target);
    user.dietPlan = Object.fromEntries(fd.entries());
    saveUser(user);
    closeModal();
    if(document.location.pathname.endsWith('coach.html')) location.reload();
  });
}

function openDietAssignModal(user){
  const diets = read(DIETS_KEY);
  if(!user.dietPlans && user.dietPlan && user.dietPlan.id){
    user.dietPlans = [user.dietPlan.id];
  }
  const assignedIds = user.dietPlans || [];
  openModal(`
    <h3>تعيين خطة دايت للعميل - ${escapeHTML(user.name)}</h3>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">
      ${diets.length===0 ? '<span>لا يوجد خطط دايت حتى الآن. أنشئها من صفحة الدايت.</span>' : diets.map(d=>{
        const active = assignedIds.includes(d.id);
        return `
        <div class="card" style="flex:1 1 200px;">
          <strong>${escapeHTML(d.title)}</strong>
          <div>السعرات: ${escapeHTML(d.calories||'---')}</div>
          <div style="margin:8px 0 0"><strong>إفطار:</strong> ${escapeHTML(d.breakfast||'---')}</div>
          <div><strong>غداء:</strong> ${escapeHTML(d.lunch||'---')}</div>
          <div style="margin-top:6px"><strong>عشاء:</strong> ${escapeHTML(d.dinner||'---')}</div>
          <div style="margin-top:6px"><strong>وجبات خفيفة:</strong> ${escapeHTML(d.snacks||'---')}</div>
          <button class="btn ${active ? 'ghost' : 'primary'} assign-btn" data-id="${d.id}" style="margin-top:10px">${active ? 'إلغاء التفعيل' : 'تفعيل هذه الخطة'}</button>
        </div>`;
      }).join('')}
    </div>
    <button class="btn ghost" id="openCoachDiets">إدارة خطط الدايت</button>
  `);
  $('#openCoachDiets').addEventListener('click',()=>{
    closeModal();
    location.href='coach-diets.html';
  });
  document.querySelectorAll('.assign-btn').forEach(btn=>{
    btn.addEventListener('click',e=>{
      const dietId = +e.target.dataset.id;
      const diet = diets.find(d=>d.id===dietId);
      if(!diet) return;
      user.dietPlans = user.dietPlans || [];
      const isActive = user.dietPlans.includes(dietId);
      if(isActive){
        user.dietPlans = user.dietPlans.filter(id=>id!==dietId);
      } else {
        user.dietPlans.push(dietId);
      }
      saveUser(user);
      alert(isActive ? 'تم إلغاء تفعيل الخطة لهذا العميل' : 'تم تفعيل الخطة لهذا العميل');
      if(document.location.pathname.endsWith('coach-users.html')) location.reload();
    });
  });
}

function renderDietPage(){
  const user = getCurrentUser();
  const planSection = $('#userDietPlan');
  const emptySection = $('#dietEmpty');
  const emptyText = $('#dietEmptyText');
  if(!user){
    planSection && planSection.classList.add('hidden');
    if(emptySection){
      emptySection.classList.remove('hidden');
      emptyText && (emptyText.textContent = 'سجل دخول أولاً لرؤية خطة الدايت الخاصة بك.');
    }
    return;
  }
  const assignedIds = (user.dietPlans || []).map(id => typeof id === 'string' ? +id : id).filter(Boolean);
  const diets = assignedIds.length > 0 ? read(DIETS_KEY).filter(d=>assignedIds.includes(d.id)) : [];
  const directPlan = (!assignedIds.length && user.dietPlan) ? user.dietPlan : null;
  const hasDiet = diets.length > 0 || directPlan;
  if(!hasDiet){
    planSection && planSection.classList.add('hidden');
    if(emptySection){
      emptySection.classList.remove('hidden');
      emptyText && (emptyText.textContent = 'لم يتم تعيين خطة دايت لك بعد. تواصل مع الكابتن للحصول على الخطة الخاصة بك.');
    }
    return;
  }
  emptySection && emptySection.classList.add('hidden');
  planSection && planSection.classList.remove('hidden');
  const plans = diets.length > 0 ? diets : [directPlan];
  // show subscription summary to the user
  const sub = user.subscription && user.subscription.startDate ? user.subscription : null;
  let subHtml = '';
  if(sub){
    const now = new Date();
    const end = new Date(sub.endDate);
    const daysLeft = Math.max(0, Math.ceil((end - now)/(1000*60*60*24)));
    subHtml = `<div class="card" style="margin-bottom:10px"><strong>حالة الاشتراك:</strong> ${sub.active && end>=now ? 'نشط' : 'منتهي'} ${sub.active && end>=now ? `- متبقي ${daysLeft} يوم` : ''}</div>`;
  }
  $('#dietPlanDetails').innerHTML = subHtml + plans.map(p=>`
    <div class="diet-card card" style="margin-bottom:12px;">
      <h4>${escapeHTML(p.title||'خطة دايت')}</h4>
      <div class="meal"><strong>السعرات:</strong> ${escapeHTML(p.calories||'غير محدد')}</div>
      <div class="meal"><strong>الإفطار:</strong> ${escapeHTML(p.breakfast||'---')}</div>
      <div class="meal"><strong>الغداء:</strong> ${escapeHTML(p.lunch||'---')}</div>
      <div class="meal"><strong>العشاء:</strong> ${escapeHTML(p.dinner||'---')}</div>
      <div class="meal"><strong>الوجبات الخفيفة:</strong> ${escapeHTML(p.snacks||'---')}</div>
      <div class="meal"><strong>ملاحظات:</strong> ${escapeHTML(p.notes||'لا يوجد')}</div>
    </div>
  `).join('');
}

/* Admin actions */
function renderAdminUsers(){
  const usersList = $('#usersList');
  if(!usersList) return;
  function refreshUsers(){
    const users = read(USERS_KEY);
    usersList.innerHTML = users.map(u=>{
      const count = (u.dietPlans || []).length;
      const summary = count > 0 ? `(${count}) خطة${count>1?'ــط':'ة'} مفعلة` : 'غير محدد';
      const sub = u.subscription && u.subscription.startDate ? u.subscription : null;
      let subText = 'غير مشترك';
      let daysLeft = null;
      if(sub){
        const now = new Date();
        const end = new Date(sub.endDate);
        daysLeft = Math.max(0, Math.ceil((end - now)/(1000*60*60*24)));
        if(sub.active && end >= now) subText = `مشترك (${daysLeft} يوم)`;
        else subText = 'منتهي';
      }
      const setLabel = (sub && sub.active) ? 'تعديل الاشتراك' : 'تفعيل الاشتراك';
      return `
      <div class="card">
        <strong>${escapeHTML(u.name)}</strong>
        <div>عمر: ${escapeHTML(u.age||'-')}</div>
        <div>حالة الاشتراك: ${escapeHTML(subText)}</div>
        <div><strong>دايت:</strong> ${summary}</div>
        <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn primary" data-id="${u.id}" data-act="set-sub">${setLabel}</button>
          ${sub && sub.active? `<button class="btn ghost" data-id="${u.id}" data-act="cancel-sub">إلغاء الاشتراك</button>` : ''}
          <button class="btn ghost" data-id="${u.id}" data-act="edit-diet">تعديل الدايت</button>
          <button class="btn ghost" data-id="${u.id}" data-act="open-chat">عرض الشات</button>
        </div>
      </div>
    `;
    }).join('');
  }
  refreshUsers();
  usersList.addEventListener('click',e=>{
    if(!e.target.matches('button')) return;
    const id = +e.target.dataset.id;
    const act = e.target.dataset.act;
    const user = read(USERS_KEY).find(x=>x.id===id);
    if(!user) return;
    if(act==='set-sub'){
      setSubscriptionModal(user);
    }
    if(act==='cancel-sub'){
      if(user.subscription){ user.subscription.active = false; saveUser(user); alert('تم إلغاء الاشتراك'); refreshUsers(); }
    }
    if(act==='edit-diet'){
      openDietAssignModal(user);
    }
    if(act==='open-chat'){
      localStorage.setItem('coachSelectedChatUser', JSON.stringify(id));
      location.href = 'coach-chat.html';
    }
  });
}

function renderAdminChatUsers(){
  const usersList = $('#usersList');
  const searchInput = $('#chatSearch');
  if(!usersList) return;
  function refreshUsers(){
    const users = read(USERS_KEY);
    const query = searchInput ? searchInput.value.trim().toLowerCase() : '';
    usersList.innerHTML = users.filter(u => {
      if(!query) return true;
      return u.name.toLowerCase().includes(query) || (u.phone||'').includes(query);
    }).map(u=>{
      const active = ADMIN_CHAT_USER===u.id ? ' active' : '';
      const sub = u.subscription && u.subscription.startDate ? u.subscription : null;
      let subText = 'غير مشترك';
      if(sub){
        const now = new Date();
        const end = new Date(sub.endDate);
        const daysLeft = Math.max(0, Math.ceil((end - now)/(1000*60*60*24)));
        if(sub.active && end >= now) subText = `مشترك (${daysLeft} يوم)`;
        else subText = 'منتهي';
      }
      return `
      <div class="chat-user-card${active}" data-id="${u.id}">
        <div class="avatar">${escapeHTML(u.name.charAt(0) || 'A')}</div>
        <div class="info">
          <strong>${escapeHTML(u.name)}</strong>
          <p>الهاتف: ${escapeHTML(u.phone||'-')}</p>
        </div>
        <div class="status">${escapeHTML(subText)}</div>
      </div>
    `}).join('');
  }
  if(searchInput){
    searchInput.addEventListener('input', refreshUsers);
  }
  refreshUsers();
  usersList.onclick = e=>{
    const card = e.target.closest('.chat-user-card');
    if(!card) return;
    const id = +card.dataset.id;
    const user = read(USERS_KEY).find(x=>x.id===id);
    if(!user) return;
    selectAdminChatUser(id);
  };
}

function selectAdminChatUser(id){
  ADMIN_CHAT_USER = id;
  localStorage.setItem('coachSelectedChatUser', JSON.stringify(id));
  renderAdminChat();
  if(location.pathname.endsWith('coach-chat.html')) renderAdminChatUsers();
}

function loadSelectedAdminChatUser(){
  const stored = localStorage.getItem('coachSelectedChatUser');
  if(!stored) return;
  const id = JSON.parse(stored);
  if(typeof id === 'number'){
    ADMIN_CHAT_USER = id;
  }
  localStorage.removeItem('coachSelectedChatUser');
}

function renderAdminWorkouts(){
  const workoutsList = $('#workoutsList');
  if(!workoutsList) return;
  function refreshWorkouts(){
    const list = read(WORKOUTS_KEY);
    workoutsList.innerHTML = list.map(w=>`<div class="card"><strong>${w.name}</strong><div>${w.desc}</div><div style="margin-top:8px"><button class="btn" data-id="${w.id}" data-act="del">حذف</button></div></div>`).join('');
  }
  if(document.getElementById('addWorkoutForm')){
    document.getElementById('addWorkoutForm').addEventListener('submit',e=>{
      e.preventDefault();
      const w = {id:Date.now(),name:$('#w-name').value,video:$('#w-video').value,rounds:$('#w-rounds').value,reps:$('#w-reps').value,desc:$('#w-desc').value};
      const list = read(WORKOUTS_KEY);list.push(w);write(WORKOUTS_KEY,list);refreshWorkouts();
      e.target.reset();
    });
  }
  workoutsList.addEventListener('click',e=>{
    if(e.target.dataset.act==='del'){
      const id = +e.target.dataset.id;
      let list = read(WORKOUTS_KEY);list = list.filter(x=>x.id!==id);write(WORKOUTS_KEY,list);refreshWorkouts();
    }
  });
  refreshWorkouts();
}

function renderAdminPayments(){
  const paymentsList = $('#paymentsList');
  if(!paymentsList) return;
  const payments = read(MESSAGES_KEY).filter(m=>m.type==='payment');
  paymentsList.innerHTML = payments.map(p=>`<div class="card"><img src="${p.img}" style="max-width:200px;display:block;border-radius:8px"/><div>${p.msg}</div><div>حالة: ${p.status}</div></div>`).join('');
}

function renderAdminDiets(){
  const dietsList = $('#dietsList');
  if(!dietsList) return;
  const diets = read(DIETS_KEY);
  dietsList.innerHTML = diets.map(d=>`
    <div class="card">
      <strong>${escapeHTML(d.title)}</strong>
      <div>السعرات: ${escapeHTML(d.calories||'---')}</div>
      <div><strong>إفطار:</strong> ${escapeHTML(d.breakfast||'---')}</div>
      <div><strong>غداء:</strong> ${escapeHTML(d.lunch||'---')}</div>
      <div><strong>عشاء:</strong> ${escapeHTML(d.dinner||'---')}</div>
      <div><strong>وجبات خفيفة:</strong> ${escapeHTML(d.snacks||'---')}</div>
      <div><strong>ملاحظات:</strong> ${escapeHTML(d.notes||'---')}</div>
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn ghost" data-id="${d.id}" data-act="del">حذف</button>
      </div>
    </div>
  `).join('');
  const addDietForm = document.getElementById('addDietForm');
  if(addDietForm && !addDietForm.dataset.bound){
    addDietForm.addEventListener('submit', e=>{
      e.preventDefault();
      const fd = new FormData(e.target);
      const diet = Object.fromEntries(fd.entries());
      diet.id = Date.now();
      const diets = read(DIETS_KEY);
      diets.push(diet);
      write(DIETS_KEY, diets);
      e.target.reset();
      renderAdminDiets();
    });
    addDietForm.dataset.bound = '1';
  }
  if(!dietsList.dataset.bound){
    dietsList.addEventListener('click', e=>{
      if(e.target.dataset.act==='del'){
        const id = +e.target.dataset.id;
        let diets = read(DIETS_KEY);
        diets = diets.filter(x=>x.id!==id);
        write(DIETS_KEY, diets);
        renderAdminDiets();
      }
    });
    dietsList.dataset.bound = '1';
  }
}

function renderAdminChat(){
  const chatThread = $('#chatThread');
  const panel = $('#chatPanel');
  if(!chatThread) return;
  const selected = ADMIN_CHAT_USER ? read(USERS_KEY).find(u=>u.id===ADMIN_CHAT_USER) : null;
  if(!selected){
    if(panel) panel.classList.add('hidden');
    chatThread.innerHTML = '';
    if(location.pathname.endsWith('coach-chat.html')) renderAdminChatUsers();
    return;
  }
  if(panel) panel.classList.remove('hidden');
  const title = $('#chatPanelTitle'); if(title) title.textContent = `الشات مع ${selected.name}`;
  const subtitle = $('#chatPanelSubtitle'); if(subtitle) subtitle.textContent = `عميل: ${selected.name}`;
  const messages = getChatMessages(selected.id);
  chatThread.innerHTML = messages.map(m=>`
    <div class="chat-message ${m.sender==='coach'?'coach':'user'}">
      <div class="chat-bubble"><strong>${m.sender==='coach'? 'الكابتن' : 'العميل'}</strong><p>${escapeHTML(m.text)}</p><small>${new Date(m.createdAt).toLocaleString('ar-EG')}</small></div>
    </div>
  `).join('') || '<p>لا توجد رسائل بعد. ابدأ المحادثة الآن.</p>';
  chatThread.scrollTop = chatThread.scrollHeight;
  const textarea = $('#adminReplyText'); if(textarea) textarea.focus();
}

function updateUserChatThread(){
  const user = getCurrentUser();
  const chatThread = $('#userChatThread');
  if(!chatThread) return;
  const messages = user ? getChatMessages(user.id) : [];
  chatThread.innerHTML = messages.map(m=>`
    <div class="chat-message ${m.sender==='coach'?'coach':'user'}">
      <div class="chat-bubble"><strong>${m.sender==='coach'? 'الكابتن' : 'أنت'}</strong><p>${escapeHTML(m.text)}</p><small>${new Date(m.createdAt).toLocaleString('ar-EG')}</small></div>
    </div>
  `).join('') || '<p>لا توجد رسائل بعد. ارسل رسالة للكابتن الآن.</p>';
  chatThread.scrollTop = chatThread.scrollHeight;
}

function renderUserChatPage(){
  const user = getCurrentUser();
  const loginBtn = $('#chatLoginBtn');
  const signupBtn = $('#chatSignupBtn');
  const status = $('#chatStatus');
  const panel = $('#userChatPanel');
  const form = $('#userChatForm');
  if(!status || !panel || !form) return;
  if(!user){
    status.classList.remove('hidden');
    panel.classList.add('hidden');
    form.classList.add('hidden');
    if(loginBtn) loginBtn.addEventListener('click', showLogin);
    if(signupBtn) signupBtn.addEventListener('click', showSignup);
    return;
  }
  status.classList.add('hidden');
  panel.classList.remove('hidden');
  form.classList.remove('hidden');
  if(loginBtn) loginBtn.classList.add('hidden');
  if(signupBtn) signupBtn.classList.add('hidden');
  updateUserChatThread();
  form.addEventListener('submit', e=>{
    e.preventDefault();
    const textarea = $('#userMessageText');
    if(!textarea) return;
    const text = textarea.value.trim();
    if(!text){
      alert('الرجاء كتابة رسالة');
      return;
    }
    sendChatMessage(user.id,'user',text);
    textarea.value = '';
    updateUserChatThread();
  });
}

function adminInit(){
  // ensure subscriptions are processed on admin pages
  processSubscriptions();
  setInterval(processSubscriptions, 60*1000);
  if(location.pathname.endsWith('coach-chat.html')){
    loadSelectedAdminChatUser();
    renderAdminChatUsers();
  } else if(location.pathname.endsWith('coach-users.html')){
    renderAdminUsers();
  } else if(location.pathname.endsWith('coach-diets.html')){
    renderAdminDiets();
  }
  renderAdminWorkouts();
  renderAdminPayments();
  renderAdminChat();
  const closePanel = $('#closeChatPanel');
  if(closePanel){
    closePanel.addEventListener('click',()=>{
      ADMIN_CHAT_USER = null;
      renderAdminChat();
    });
  }
  const adminChatForm = $('#adminChatForm');
  if(adminChatForm){
    adminChatForm.addEventListener('submit', e => {
      e.preventDefault();
      if(!ADMIN_CHAT_USER) return;
      const textarea = $('#adminReplyText');
      if(!textarea) return;
      const text = textarea.value.trim();
      if(!text){
        alert('اكتب رسالة قبل الإرسال');
        return;
      }
      sendChatMessage(ADMIN_CHAT_USER,'coach',text);
      textarea.value = '';
      renderAdminChat();
    });
  }
}

/* Hook up top buttons and page-specific inits */
document.addEventListener('DOMContentLoaded',()=>{
  // ensure subscriptions processed on every page load
  try{ processSubscriptions(); }catch(e){}
  // header buttons
  if($('#signupBtn')) $('#signupBtn').addEventListener('click',showSignup);
  if($('#startNow')) $('#startNow').addEventListener('click',showSignup);
  if($('#loginBtn')) $('#loginBtn').addEventListener('click',showLogin);
  if($('#headerChatBtn')) $('#headerChatBtn').addEventListener('click',()=>{ location.href='chat.html'; });

  // modal overlay click to close
  $('#modalOverlay') && $('#modalOverlay').addEventListener('click',(e)=>{ if(e.target.id==='modalOverlay') closeModal(); });

  // subscription page send
  const sendTransfer = $('#sendTransfer');
  if(sendTransfer){
    sendTransfer.addEventListener('click',()=>{
      const f = document.getElementById('transferImage').files[0];
      const msg = $('#transferMessage').value||'';
      if(!f){alert('اختر صورة التحويل');return}
      const r = new FileReader(); r.onload=()=>{
        const messages = read(MESSAGES_KEY); messages.push({id:Date.now(),type:'payment',img:r.result,msg,plan:'manual',createdAt:new Date().toISOString(),status:'pending'}); write(MESSAGES_KEY,messages);alert('تم ارسال الصورة');}
      r.readAsDataURL(f);
    });
  }

  // subscription buttons defined inline call startSubscription

  // page-specific
  if(location.pathname.endsWith('workouts.html')) renderWorkouts();
  if(location.pathname.endsWith('diet.html')) renderDietPage();
  if(document.body.classList.contains('admin')){
    adminInit();
  }
});
