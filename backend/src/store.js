const MS_PER_DAY = 86_400_000;

function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

function addDays(isoDate, days) {
  const ts = Date.parse(`${isoDate}T00:00:00.000Z`);
  return toIsoDate(new Date(ts + days * MS_PER_DAY));
}

function daysBetween(startIso, endIso) {
  const start = Date.parse(`${startIso}T00:00:00.000Z`);
  const end = Date.parse(`${endIso}T00:00:00.000Z`);
  return Math.max(0, Math.round((end - start) / MS_PER_DAY));
}

export function createDefaultSeed(now = new Date()) {
  const today = toIsoDate(now);
  return {
    books: [
      {
        id: 1,
        title: 'The Pragmatic Programmer',
        author: 'David Thomas & Andrew Hunt',
        isbn: '978-0135957059',
        category: 'Technology',
        shelf: 'A-12',
        totalCopies: 3,
        availableCopies: 2,
      },
      {
        id: 2,
        title: 'Designing Data-Intensive Applications',
        author: 'Martin Kleppmann',
        isbn: '978-1449373320',
        category: 'Technology',
        shelf: 'A-14',
        totalCopies: 2,
        availableCopies: 1,
      },
      {
        id: 3,
        title: 'The Design of Everyday Things',
        author: 'Don Norman',
        isbn: '978-0465050659',
        category: 'Design',
        shelf: 'B-04',
        totalCopies: 2,
        availableCopies: 2,
      },
      {
        id: 4,
        title: 'Atomic Habits',
        author: 'James Clear',
        isbn: '978-0735211292',
        category: 'Self-Growth',
        shelf: 'C-08',
        totalCopies: 1,
        availableCopies: 0,
      },
      {
        id: 5,
        title: 'Dune',
        author: 'Frank Herbert',
        isbn: '978-0441172719',
        category: 'Fiction',
        shelf: 'D-02',
        totalCopies: 3,
        availableCopies: 3,
      },
      {
        id: 6,
        title: 'Sapiens: A Brief History of Humankind',
        author: 'Yuval Noah Harari',
        isbn: '978-0062316097',
        category: 'History',
        shelf: 'E-11',
        totalCopies: 2,
        availableCopies: 2,
      },
    ],
    members: [
      {
        id: 1,
        name: 'Aarav Mehta',
        email: 'aarav.mehta@example.com',
        cardCode: 'LIB-1001',
        joinedAt: addDays(today, -120),
      },
      {
        id: 2,
        name: 'Elena Rostova',
        email: 'elena.r@example.com',
        cardCode: 'LIB-1002',
        joinedAt: addDays(today, -85),
      },
      {
        id: 3,
        name: 'Marcus Vance',
        email: 'm.vance@example.com',
        cardCode: 'LIB-1003',
        joinedAt: addDays(today, -40),
      },
      {
        id: 4,
        name: 'Priya Nair',
        email: 'priya.nair@example.com',
        cardCode: 'LIB-1004',
        joinedAt: addDays(today, -15),
      },
    ],
    loans: [
      {
        id: 1,
        bookId: 4,
        memberId: 1,
        issuedAt: addDays(today, -17),
        dueDate: addDays(today, -3),
        returnedAt: null,
      },
      {
        id: 2,
        bookId: 1,
        memberId: 2,
        issuedAt: addDays(today, -9),
        dueDate: addDays(today, 5),
        returnedAt: null,
      },
      {
        id: 3,
        bookId: 2,
        memberId: 3,
        issuedAt: addDays(today, -3),
        dueDate: addDays(today, 11),
        returnedAt: null,
      },
      {
        id: 4,
        bookId: 3,
        memberId: 4,
        issuedAt: addDays(today, -20),
        dueDate: addDays(today, -6),
        returnedAt: addDays(today, -7),
      },
    ],
  };
}

/**
 * In-memory Library Management store (no database required; resets on restart).
 */
export function createLibraryStore(seed = createDefaultSeed(), now = () => new Date()) {
  const books = seed.books.map((b) => ({ ...b }));
  const members = seed.members.map((m) => ({ ...m }));
  const loans = seed.loans.map((l) => ({ ...l }));

  let nextBookId = books.length ? Math.max(...books.map((b) => b.id)) + 1 : 1;
  let nextMemberId = members.length ? Math.max(...members.map((m) => m.id)) + 1 : 1;
  let nextLoanId = loans.length ? Math.max(...loans.map((l) => l.id)) + 1 : 1;

  function todayStr() {
    return toIsoDate(now());
  }

  function enrichLoan(loan) {
    const book = books.find((b) => b.id === loan.bookId);
    const member = members.find((m) => m.id === loan.memberId);
    const today = todayStr();

    let status = 'active';
    let daysOverdue = 0;

    if (loan.returnedAt) {
      status = 'returned';
    } else if (today > loan.dueDate) {
      status = 'overdue';
      daysOverdue = daysBetween(loan.dueDate, today);
    }

    return {
      ...loan,
      bookTitle: book ? book.title : 'Unknown Book',
      bookAuthor: book ? book.author : '',
      memberName: member ? member.name : 'Unknown Member',
      memberCardCode: member ? member.cardCode : '',
      status,
      daysOverdue,
    };
  }

  return {
    getSummary() {
      const enrichedLoans = loans.map(enrichLoan);
      const totalCopies = books.reduce((sum, b) => sum + b.totalCopies, 0);
      const availableCopies = books.reduce((sum, b) => sum + b.availableCopies, 0);
      const activeLoans = enrichedLoans.filter((l) => l.status !== 'returned').length;
      const overdueLoans = enrichedLoans.filter((l) => l.status === 'overdue').length;

      return {
        totalBooks: books.length,
        totalCopies,
        availableCopies,
        checkedOutCopies: totalCopies - availableCopies,
        activeLoans,
        overdueLoans,
        totalMembers: members.length,
      };
    },

    listBooks({ q = '', category = '', availability = '' } = {}) {
      const needle = String(q).trim().toLowerCase();
      const catFilter = String(category).trim().toLowerCase();
      const availFilter = String(availability).trim().toLowerCase();

      return books
        .filter((book) => {
          if (needle) {
            const haystack = `${book.title} ${book.author} ${book.isbn} ${book.shelf}`.toLowerCase();
            if (!haystack.includes(needle)) return false;
          }
          if (catFilter && catFilter !== 'all' && book.category.toLowerCase() !== catFilter) {
            return false;
          }
          if (availFilter === 'available' && book.availableCopies <= 0) return false;
          if (availFilter === 'out' && book.availableCopies > 0) return false;
          return true;
        })
        .map((book) => ({ ...book }));
    },

    addBook(input = {}) {
      const title = String(input.title ?? '').trim();
      const author = String(input.author ?? '').trim();
      const isbn = String(input.isbn ?? '').trim() || `978-000000${String(nextBookId).padStart(4, '0')}`;
      const category = String(input.category ?? '').trim() || 'General';
      const shelf = String(input.shelf ?? '').trim() || 'G-01';
      const totalCopies = input.totalCopies === undefined ? 1 : Number(input.totalCopies);

      if (!title) return { status: 400, error: 'Book title is required.' };
      if (!author) return { status: 400, error: 'Author name is required.' };
      if (!Number.isInteger(totalCopies) || totalCopies < 1 || totalCopies > 500) {
        return { status: 400, error: 'Total copies must be an integer between 1 and 500.' };
      }

      const book = {
        id: nextBookId++,
        title,
        author,
        isbn,
        category,
        shelf,
        totalCopies,
        availableCopies: totalCopies,
      };
      books.unshift(book);
      return { status: 201, book: { ...book } };
    },

    removeBook(id) {
      const index = books.findIndex((b) => b.id === id);
      if (index === -1) return { status: 404, error: 'Book not found.' };

      const hasOpenLoan = loans.some((l) => l.bookId === id && !l.returnedAt);
      if (hasOpenLoan) {
        return { status: 409, error: 'Cannot delete a book with active or overdue loans.' };
      }

      books.splice(index, 1);
      return { status: 204 };
    },

    listMembers({ q = '' } = {}) {
      const needle = String(q).trim().toLowerCase();
      const enrichedLoans = loans.map(enrichLoan);

      return members
        .filter((member) => {
          if (!needle) return true;
          const haystack = `${member.name} ${member.email} ${member.cardCode}`.toLowerCase();
          return haystack.includes(needle);
        })
        .map((member) => {
          const memberLoans = enrichedLoans.filter((l) => l.memberId === member.id);
          return {
            ...member,
            activeLoanCount: memberLoans.filter((l) => l.status !== 'returned').length,
            overdueLoanCount: memberLoans.filter((l) => l.status === 'overdue').length,
          };
        });
    },

    addMember(input = {}) {
      const name = String(input.name ?? '').trim();
      const email = String(input.email ?? '').trim();

      if (!name) return { status: 400, error: 'Member name is required.' };
      if (!email || !email.includes('@')) return { status: 400, error: 'A valid email is required.' };

      const id = nextMemberId++;
      const member = {
        id,
        name,
        email,
        cardCode: `LIB-${1000 + id}`,
        joinedAt: todayStr(),
      };
      members.unshift(member);
      return {
        status: 201,
        member: { ...member, activeLoanCount: 0, overdueLoanCount: 0 },
      };
    },

    listLoans({ status = 'all' } = {}) {
      const filter = String(status).trim().toLowerCase();
      const all = loans.map(enrichLoan).sort((a, b) => b.id - a.id);

      if (!filter || filter === 'all') return all;
      if (filter === 'open') return all.filter((l) => l.status !== 'returned');
      return all.filter((l) => l.status === filter);
    },

    issueLoan(input = {}) {
      const bookId = Number(input.bookId);
      const memberId = Number(input.memberId);
      const today = todayStr();
      const dueDate = input.dueDate ? String(input.dueDate).trim() : addDays(today, 14);

      if (!Number.isInteger(bookId) || !Number.isInteger(memberId)) {
        return { status: 400, error: 'Valid bookId and memberId are required.' };
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
        return { status: 400, error: 'dueDate must be formatted as YYYY-MM-DD.' };
      }

      const book = books.find((b) => b.id === bookId);
      if (!book) return { status: 404, error: 'Book not found.' };

      const member = members.find((m) => m.id === memberId);
      if (!member) return { status: 404, error: 'Member not found.' };

      if (book.availableCopies <= 0) {
        return { status: 409, error: `"${book.title}" has no available copies right now.` };
      }

      book.availableCopies -= 1;
      const loan = {
        id: nextLoanId++,
        bookId: book.id,
        memberId: member.id,
        issuedAt: today,
        dueDate,
        returnedAt: null,
      };
      loans.push(loan);
      return { status: 201, loan: enrichLoan(loan) };
    },

    returnLoan(id) {
      const loan = loans.find((l) => l.id === id);
      if (!loan) return { status: 404, error: 'Loan record not found.' };
      if (loan.returnedAt) {
        return { status: 409, error: 'This book has already been returned.' };
      }

      loan.returnedAt = todayStr();
      const book = books.find((b) => b.id === loan.bookId);
      if (book && book.availableCopies < book.totalCopies) {
        book.availableCopies += 1;
      }

      return { status: 200, loan: enrichLoan(loan) };
    },
  };
}
