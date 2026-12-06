const state = {
  view: 'overview',
  summary: null,
  books: [],
  members: [],
  loans: [],
  filters: {
    bookQuery: '',
    bookCategory: 'all',
    bookAvailability: 'all',
    loanStatus: 'all',
    memberQuery: '',
  },
};

const VIEW_META = {
  overview: {
    title: 'Library Overview',
    subtitle: 'Daily snapshot of collection health, circulation, and overdue returns.',
  },
  catalog: {
    title: 'Book Catalog',
    subtitle: 'Search titles, check shelf availability, and manage library inventory.',
  },
  circulation: {
    title: 'Circulation Desk',
    subtitle: 'Issue books to members, monitor due dates, and check returns back in.',
  },
  members: {
    title: 'Member Directory',
    subtitle: 'Registered borrowers, active card numbers, and loan standing.',
  },
};

const el = {
  pageTitle: document.getElementById('page-title'),
  pageSubtitle: document.getElementById('page-subtitle'),
  navOverdueBadge: document.getElementById('nav-overdue-badge'),
  kpiTitles: document.getElementById('kpi-titles'),
  kpiCopiesSub: document.getElementById('kpi-copies-sub'),
  kpiAvailable: document.getElementById('kpi-available'),
  kpiActive: document.getElementById('kpi-active'),
  kpiOverdue: document.getElementById('kpi-overdue'),
  kpiOverdueCard: document.getElementById('kpi-overdue-card'),
  kpiMembersSub: document.getElementById('kpi-members-sub'),
  overdueList: document.getElementById('overdue-list'),
  recentLoansList: document.getElementById('recent-loans-list'),
  bookSearch: document.getElementById('book-search'),
  bookCategory: document.getElementById('book-category'),
  booksTbody: document.getElementById('books-tbody'),
  loansTbody: document.getElementById('loans-tbody'),
  memberSearch: document.getElementById('member-search'),
  membersGrid: document.getElementById('members-grid'),
  issueModal: document.getElementById('issue-modal'),
  issueForm: document.getElementById('issue-form'),
  issueBookSelect: document.getElementById('issue-book-select'),
  issueMemberSelect: document.getElementById('issue-member-select'),
  issueDueDate: document.getElementById('issue-due-date'),
  bookModal: document.getElementById('book-modal'),
  bookForm: document.getElementById('book-form'),
  memberModal: document.getElementById('member-modal'),
  memberForm: document.getElementById('member-form'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;

function showToast(message, isError = false) {
  el.toast.textContent = message;
  el.toast.className = `toast${isError ? ' error' : ''}`;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, 3200);
}

const API_BASE_URL = window.API_BASE_URL || 'http://127.0.0.1:5173';

async function api(path, options = {}) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function defaultDueDate(days = 14) {
  const date = new Date(Date.now() + days * 86_400_000);
  return date.toISOString().slice(0, 10);
}

function setView(viewName) {
  state.view = viewName;
  const meta = VIEW_META[viewName];
  el.pageTitle.textContent = meta.title;
  el.pageSubtitle.textContent = meta.subtitle;

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });

  document.querySelectorAll('.view').forEach((section) => {
    section.hidden = section.id !== `view-${viewName}`;
  });
}

function makeBadge(text, variant) {
  const span = document.createElement('span');
  span.className = `badge ${variant}`;
  span.textContent = text;
  return span;
}

function makeLoanStatusBadge(loan) {
  if (loan.status === 'overdue') {
    return makeBadge(`Overdue • ${loan.daysOverdue}d`, 'danger');
  }
  if (loan.status === 'returned') {
    return makeBadge('Returned', 'ok');
  }
  return makeBadge('Active', 'info');
}

function renderOverview() {
  const s = state.summary;
  if (!s) return;

  el.kpiTitles.textContent = String(s.totalBooks);
  el.kpiCopiesSub.textContent = `${s.totalCopies} total copies`;
  el.kpiAvailable.textContent = String(s.availableCopies);
  el.kpiActive.textContent = String(s.activeLoans);
  el.kpiOverdue.textContent = String(s.overdueLoans);
  el.kpiMembersSub.textContent = `Across ${s.totalMembers} members`;
  el.kpiOverdueCard.classList.toggle('alert', s.overdueLoans > 0);

  if (s.overdueLoans > 0) {
    el.navOverdueBadge.hidden = false;
    el.navOverdueBadge.textContent = String(s.overdueLoans);
  } else {
    el.navOverdueBadge.hidden = true;
  }

  // Overdue attention list
  const overdueLoans = state.loans.filter((l) => l.status === 'overdue');
  el.overdueList.replaceChildren();
  if (overdueLoans.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    empty.textContent = 'All active loans are currently on schedule.';
    el.overdueList.appendChild(empty);
  } else {
    for (const loan of overdueLoans) {
      const row = document.createElement('div');
      row.className = 'stack-item';

      const info = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'stack-title';
      title.textContent = loan.bookTitle;

      const meta = document.createElement('div');
      meta.className = 'stack-meta';
      meta.textContent = `${loan.memberName} (${loan.memberCardCode}) • Due ${loan.dueDate} • ${loan.daysOverdue}d overdue`;
      info.append(title, meta);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-secondary btn-sm';
      btn.textContent = 'Mark Returned';
      btn.addEventListener('click', () => handleReturnLoan(loan));

      row.append(info, btn);
      el.overdueList.appendChild(row);
    }
  }

  // Recent loans list
  const recent = state.loans.slice(0, 5);
  el.recentLoansList.replaceChildren();
  if (recent.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    empty.textContent = 'No circulation records yet.';
    el.recentLoansList.appendChild(empty);
  } else {
    for (const loan of recent) {
      const row = document.createElement('div');
      row.className = 'stack-item';

      const info = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'stack-title';
      title.textContent = loan.bookTitle;

      const meta = document.createElement('div');
      meta.className = 'stack-meta';
      meta.textContent = `${loan.memberName} • Issued ${loan.issuedAt}`;
      info.append(title, meta);

      row.append(info, makeLoanStatusBadge(loan));
      el.recentLoansList.appendChild(row);
    }
  }
}

function syncCategoryOptions() {
  const current = state.filters.bookCategory;
  const categories = [...new Set(state.books.map((b) => b.category))].sort();
  el.bookCategory.replaceChildren();

  const allOpt = document.createElement('option');
  allOpt.value = 'all';
  allOpt.textContent = 'All Categories';
  el.bookCategory.appendChild(allOpt);

  for (const cat of categories) {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    el.bookCategory.appendChild(opt);
  }

  if (categories.includes(current)) {
    el.bookCategory.value = current;
  } else {
    el.bookCategory.value = 'all';
    state.filters.bookCategory = 'all';
  }
}

function renderCatalog() {
  const { bookQuery, bookCategory, bookAvailability } = state.filters;
  const needle = bookQuery.trim().toLowerCase();

  const filtered = state.books.filter((book) => {
    if (needle) {
      const haystack = `${book.title} ${book.author} ${book.isbn} ${book.shelf}`.toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    if (bookCategory !== 'all' && book.category !== bookCategory) return false;
    if (bookAvailability === 'available' && book.availableCopies <= 0) return false;
    if (bookAvailability === 'out' && book.availableCopies > 0) return false;
    return true;
  });

  el.booksTbody.replaceChildren();
  if (filtered.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 4;
    td.innerHTML = '<div class="empty-box">No books match your search or filters.</div>';
    tr.appendChild(td);
    el.booksTbody.appendChild(tr);
    return;
  }

  for (const book of filtered) {
    const tr = document.createElement('tr');

    // Book info
    const tdBook = document.createElement('td');
    const title = document.createElement('div');
    title.className = 'cell-title';
    title.textContent = book.title;
    const sub = document.createElement('div');
    sub.className = 'cell-sub';
    sub.textContent = `${book.author} • ISBN ${book.isbn}`;
    tdBook.append(title, sub);

    // Category & Shelf
    const tdCat = document.createElement('td');
    const catName = document.createElement('div');
    catName.textContent = book.category;
    const shelf = document.createElement('span');
    shelf.className = 'shelf-tag';
    shelf.textContent = `Shelf ${book.shelf}`;
    tdCat.append(catName, shelf);

    // Availability
    const tdAvail = document.createElement('td');
    let badge;
    if (book.availableCopies === 0) {
      badge = makeBadge('Out of stock (0/' + book.totalCopies + ')', 'danger');
    } else if (book.availableCopies === 1 && book.totalCopies > 1) {
      badge = makeBadge(`Low stock (1/${book.totalCopies})`, 'warn');
    } else {
      badge = makeBadge(`${book.availableCopies}/${book.totalCopies} available`, 'ok');
    }
    tdAvail.appendChild(badge);

    // Actions
    const tdActions = document.createElement('td');
    tdActions.className = 'align-right';
    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'row-actions';

    const issueBtn = document.createElement('button');
    issueBtn.type = 'button';
    issueBtn.className = 'btn btn-secondary btn-sm';
    issueBtn.textContent = 'Issue';
    issueBtn.disabled = book.availableCopies <= 0;
    issueBtn.addEventListener('click', () => openIssueModal(book.id));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger-ghost btn-sm';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => handleDeleteBook(book));

    actionsWrap.append(issueBtn, delBtn);
    tdActions.appendChild(actionsWrap);

    tr.append(tdBook, tdCat, tdAvail, tdActions);
    el.booksTbody.appendChild(tr);
  }
}

function renderLoans() {
  const statusFilter = state.filters.loanStatus;
  const filtered = state.loans.filter((loan) => {
    if (statusFilter === 'all') return true;
    return loan.status === statusFilter;
  });

  el.loansTbody.replaceChildren();
  if (filtered.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.innerHTML = '<div class="empty-box">No loans match the selected status.</div>';
    tr.appendChild(td);
    el.loansTbody.appendChild(tr);
    return;
  }

  for (const loan of filtered) {
    const tr = document.createElement('tr');

    const tdBook = document.createElement('td');
    const title = document.createElement('div');
    title.className = 'cell-title';
    title.textContent = loan.bookTitle;
    const author = document.createElement('div');
    author.className = 'cell-sub';
    author.textContent = loan.bookAuthor;
    tdBook.append(title, author);

    const tdMember = document.createElement('td');
    const memberName = document.createElement('div');
    memberName.className = 'cell-title';
    memberName.textContent = loan.memberName;
    const cardCode = document.createElement('div');
    cardCode.className = 'cell-sub';
    cardCode.textContent = loan.memberCardCode;
    tdMember.append(memberName, cardCode);

    const tdDates = document.createElement('td');
    const due = document.createElement('div');
    due.textContent = `Due ${loan.dueDate}`;
    const issued = document.createElement('div');
    issued.className = 'cell-sub';
    issued.textContent = `Issued ${loan.issuedAt}`;
    tdDates.append(due, issued);

    const tdStatus = document.createElement('td');
    tdStatus.appendChild(makeLoanStatusBadge(loan));

    const tdAction = document.createElement('td');
    tdAction.className = 'align-right';
    if (loan.status === 'returned') {
      const span = document.createElement('span');
      span.className = 'cell-sub';
      span.textContent = `Returned ${loan.returnedAt}`;
      tdAction.appendChild(span);
    } else {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-secondary btn-sm';
      btn.textContent = 'Return Book';
      btn.addEventListener('click', () => handleReturnLoan(loan));
      tdAction.appendChild(btn);
    }

    tr.append(tdBook, tdMember, tdDates, tdStatus, tdAction);
    el.loansTbody.appendChild(tr);
  }
}

function renderMembers() {
  const needle = state.filters.memberQuery.trim().toLowerCase();
  const filtered = state.members.filter((m) => {
    if (!needle) return true;
    return `${m.name} ${m.email} ${m.cardCode}`.toLowerCase().includes(needle);
  });

  el.membersGrid.replaceChildren();
  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    empty.textContent = 'No members match your search.';
    el.membersGrid.appendChild(empty);
    return;
  }

  for (const member of filtered) {
    const card = document.createElement('article');
    card.className = 'member-card';

    const top = document.createElement('div');
    top.className = 'member-top';

    const info = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'cell-title';
    name.textContent = member.name;
    const email = document.createElement('div');
    email.className = 'cell-sub';
    email.textContent = member.email;
    info.append(name, email);

    const code = document.createElement('span');
    code.className = 'card-code';
    code.textContent = member.cardCode;
    top.append(info, code);

    const joined = document.createElement('div');
    joined.className = 'cell-sub';
    joined.textContent = `Member since ${member.joinedAt}`;

    const badges = document.createElement('div');
    badges.className = 'member-badges';
    if (member.activeLoanCount === 0) {
      badges.appendChild(makeBadge('No active loans', 'ok'));
    } else {
      badges.appendChild(makeBadge(`${member.activeLoanCount} active loan${member.activeLoanCount > 1 ? 's' : ''}`, 'info'));
    }
    if (member.overdueLoanCount > 0) {
      badges.appendChild(makeBadge(`${member.overdueLoanCount} overdue`, 'danger'));
    }

    card.append(top, joined, badges);
    el.membersGrid.appendChild(card);
  }
}

function renderAll() {
  renderOverview();
  syncCategoryOptions();
  renderCatalog();
  renderLoans();
  renderMembers();
}

async function refreshData() {
  const [summary, booksData, membersData, loansData] = await Promise.all([
    api('/api/summary'),
    api('/api/books'),
    api('/api/members'),
    api('/api/loans'),
  ]);
  state.summary = summary;
  state.books = booksData.books;
  state.members = membersData.members;
  state.loans = loansData.loans;
  renderAll();
}

function openIssueModal(preselectedBookId = null) {
  const availableBooks = state.books.filter((b) => b.availableCopies > 0);
  if (availableBooks.length === 0) {
    showToast('No copies are currently available to issue.', true);
    return;
  }
  if (state.members.length === 0) {
    showToast('Please register a member first.', true);
    return;
  }

  el.issueBookSelect.replaceChildren();
  for (const book of availableBooks) {
    const opt = document.createElement('option');
    opt.value = String(book.id);
    opt.textContent = `${book.title} (${book.availableCopies} avail.)`;
    el.issueBookSelect.appendChild(opt);
  }
  if (preselectedBookId) {
    el.issueBookSelect.value = String(preselectedBookId);
  }

  el.issueMemberSelect.replaceChildren();
  for (const member of state.members) {
    const opt = document.createElement('option');
    opt.value = String(member.id);
    opt.textContent = `${member.name} (${member.cardCode})`;
    el.issueMemberSelect.appendChild(opt);
  }

  el.issueDueDate.value = defaultDueDate(14);
  el.issueModal.showModal();
}

async function handleReturnLoan(loan) {
  try {
    await api(`/api/loans/${loan.id}/return`, { method: 'POST' });
    await refreshData();
    showToast(`Returned "${loan.bookTitle}"`);
  } catch (err) {
    showToast(err.message, true);
  }
}

async function handleDeleteBook(book) {
  try {
    await api(`/api/books/${book.id}`, { method: 'DELETE' });
    await refreshData();
    showToast(`Removed "${book.title}" from catalog`);
  } catch (err) {
    showToast(err.message, true);
  }
}

// Navigation & Events
document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => setView(btn.dataset.view));
});

document.querySelectorAll('[data-goto]').forEach((btn) => {
  btn.addEventListener('click', () => setView(btn.dataset.goto));
});

document.getElementById('open-issue-btn').addEventListener('click', () => openIssueModal());
document.getElementById('open-issue-btn-2').addEventListener('click', () => openIssueModal());
document.getElementById('open-book-btn').addEventListener('click', () => el.bookModal.showModal());
document.getElementById('open-member-btn').addEventListener('click', () => el.memberModal.showModal());

document.querySelectorAll('[data-close-modal]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById(btn.dataset.closeModal).close();
  });
});

document.querySelectorAll('dialog.modal').forEach((dialog) => {
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
});

el.bookSearch.addEventListener('input', (e) => {
  state.filters.bookQuery = e.target.value;
  renderCatalog();
});

el.bookCategory.addEventListener('change', (e) => {
  state.filters.bookCategory = e.target.value;
  renderCatalog();
});

document.querySelectorAll('[data-avail]').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('[data-avail]').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    state.filters.bookAvailability = chip.dataset.avail;
    renderCatalog();
  });
});

document.querySelectorAll('[data-loan-status]').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('[data-loan-status]').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    state.filters.loanStatus = chip.dataset.loanStatus;
    renderLoans();
  });
});

el.memberSearch.addEventListener('input', (e) => {
  state.filters.memberQuery = e.target.value;
  renderMembers();
});

el.issueForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await api('/api/loans', {
      method: 'POST',
      body: JSON.stringify({
        bookId: Number(el.issueBookSelect.value),
        memberId: Number(el.issueMemberSelect.value),
        dueDate: el.issueDueDate.value,
      }),
    });
    el.issueModal.close();
    await refreshData();
    showToast(`Issued "${data.loan.bookTitle}" to ${data.loan.memberName}`);
  } catch (err) {
    showToast(err.message, true);
  }
});

el.bookForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await api('/api/books', {
      method: 'POST',
      body: JSON.stringify({
        title: document.getElementById('book-title').value,
        author: document.getElementById('book-author').value,
        category: document.getElementById('book-category-input').value,
        shelf: document.getElementById('book-shelf').value,
        isbn: document.getElementById('book-isbn').value,
        totalCopies: Number(document.getElementById('book-copies').value),
      }),
    });
    el.bookForm.reset();
    document.getElementById('book-category-input').value = 'Technology';
    document.getElementById('book-shelf').value = 'A-15';
    document.getElementById('book-copies').value = '2';
    el.bookModal.close();
    await refreshData();
    showToast(`Added "${data.book.title}" to catalog`);
  } catch (err) {
    showToast(err.message, true);
  }
});

el.memberForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await api('/api/members', {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('member-name').value,
        email: document.getElementById('member-email').value,
      }),
    });
    el.memberForm.reset();
    el.memberModal.close();
    await refreshData();
    showToast(`Registered ${data.member.name} (${data.member.cardCode})`);
  } catch (err) {
    showToast(err.message, true);
  }
});

refreshData().catch((err) => showToast(err.message, true));
