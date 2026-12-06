import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiServer } from '../src/server.js';
import { createDefaultSeed, createLibraryStore } from '../src/store.js';

async function withServer(fn, fixedDate = new Date('2026-12-06T00:00:00.000Z')) {
  const store = createLibraryStore(createDefaultSeed(fixedDate), () => fixedDate);
  const server = createApiServer(store);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('health check and CORS headers work for separate frontend', async () => {
  await withServer(async (baseUrl) => {
    const preflight = await fetch(`${baseUrl}/api/books`, { method: 'OPTIONS' });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), '*');

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');
  });
});

test('returns dashboard summary including overdue count', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/summary`);
    assert.equal(res.status, 200);
    const summary = await res.json();
    assert.equal(summary.totalBooks, 6);
    assert.equal(summary.totalMembers, 4);
    assert.equal(summary.activeLoans, 3);
    assert.equal(summary.overdueLoans, 1);
  });
});

test('supports searching, filtering, adding, and safely deleting books', async () => {
  await withServer(async (baseUrl) => {
    const searchRes = await fetch(`${baseUrl}/api/books?q=dune&availability=available`);
    assert.equal(searchRes.status, 200);
    const searchData = await searchRes.json();
    assert.equal(searchData.books.length, 1);
    assert.equal(searchData.books[0].title, 'Dune');

    const blockedDel = await fetch(`${baseUrl}/api/books/4`, { method: 'DELETE' });
    assert.equal(blockedDel.status, 409);

    const createRes = await fetch(`${baseUrl}/api/books`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Clean Architecture',
        author: 'Robert C. Martin',
        category: 'Technology',
        shelf: 'A-18',
        totalCopies: 2,
      }),
    });
    assert.equal(createRes.status, 201);
    const { book } = await createRes.json();
    assert.equal(book.availableCopies, 2);

    const delRes = await fetch(`${baseUrl}/api/books/${book.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 204);
  });
});

test('supports registering members and issuing/returning loans with stock rules', async () => {
  await withServer(async (baseUrl) => {
    const memberRes = await fetch(`${baseUrl}/api/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Nadia Kapoor', email: 'nadia@example.com' }),
    });
    assert.equal(memberRes.status, 201);
    const { member } = await memberRes.json();
    assert.equal(member.cardCode, 'LIB-1005');

    const outOfStockRes = await fetch(`${baseUrl}/api/loans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookId: 4, memberId: member.id }),
    });
    assert.equal(outOfStockRes.status, 409);

    const issueRes = await fetch(`${baseUrl}/api/loans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookId: 5, memberId: member.id, dueDate: '2026-12-20' }),
    });
    assert.equal(issueRes.status, 201);
    const { loan } = await issueRes.json();
    assert.equal(loan.status, 'active');

    const returnRes = await fetch(`${baseUrl}/api/loans/${loan.id}/return`, { method: 'POST' });
    assert.equal(returnRes.status, 200);
    const returned = await returnRes.json();
    assert.equal(returned.loan.status, 'returned');

    const dupReturnRes = await fetch(`${baseUrl}/api/loans/${loan.id}/return`, { method: 'POST' });
    assert.equal(dupReturnRes.status, 409);
  });
});

test('computes overdue status and daysOverdue accurately', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/loans?status=overdue`);
    assert.equal(res.status, 200);
    const { loans } = await res.json();
    assert.equal(loans.length, 1);
    assert.equal(loans[0].status, 'overdue');
    assert.equal(loans[0].daysOverdue, 3);
  });
});
