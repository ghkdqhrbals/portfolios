(() => {
  const compose = document.querySelector('#guestbook-compose');
  const entries = document.querySelector('#guestbook-entries');
  const pager = document.querySelector('#guestbook-pages');
  const retry = document.querySelector('#guestbook-retry');
  const status = document.querySelector('#guestbook-status');
  const requestedPage = Number(new URL(location.href).searchParams.get('page'));
  let currentPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  let loadSequence = 0;

  async function request(method = 'GET', data, query = '') {
    const response = await fetch('/api/guestbook' + query, {
      method,
      headers: data ? { 'Content-Type': 'application/json' } : {},
      body: data ? JSON.stringify(data) : undefined
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) throw new Error(result?.error || '방명록에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.');
    return result;
  }

  function setAuthor(entry, name = '') {
    entry.dataset.displayName = name;
    entry.querySelector('header strong').textContent = name || 'anonymous';
  }

  function entryElement(item) {
    const entry = document.querySelector('#guestbook-entry').content.firstElementChild.cloneNode(true);
    entry.dataset.id = item.id;
    setAuthor(entry, item.display_name);
    const time = entry.querySelector('time');
    time.dateTime = item.created_at;
    time.textContent = new Date(item.created_at).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' });
    entry.querySelector('.guestbook-text').textContent = item.body;
    return entry;
  }

  function pageUrl(page) {
    const url = new URL(location.href);
    if (page === 1) url.searchParams.delete('page');
    else url.searchParams.set('page', page);
    return url;
  }

  function renderPages(page, pages) {
    pager.replaceChildren();
    if (pages <= 1) return;
    function link(number, text, label) {
      const anchor = document.createElement('a');
      anchor.href = pageUrl(number);
      anchor.textContent = text;
      anchor.setAttribute('aria-label', label);
      if (number === page) anchor.setAttribute('aria-current', 'page');
      pager.append(anchor);
    }
    if (page > 1) link(page - 1, '‹', '이전 페이지');
    let previous = 0;
    const start = Math.max(1, Math.min(page - 2, pages - 4));
    for (const number of new Set([1, ...Array.from({ length: Math.min(pages, 5) }, (_, i) => start + i), pages])) {
      if (number - previous > 1) pager.append(document.createTextNode('…'));
      link(number, String(number), number + '페이지');
      previous = number;
    }
    if (page < pages) link(page + 1, '›', '다음 페이지');
  }

  async function load(page = currentPage) {
    const sequence = ++loadSequence;
    status.textContent = '';
    retry.hidden = true;
    try {
      const result = await request('GET', undefined, '?page=' + page);
      if (sequence !== loadSequence) return;
      currentPage = result.page;
      history.replaceState(null, '', pageUrl(currentPage));
      entries.replaceChildren(...result.items.map(entryElement));
      renderPages(currentPage, result.pages);
    } catch (error) {
      if (sequence !== loadSequence) return;
      status.textContent = error.message;
      currentPage = page;
      retry.hidden = false;
    }
  }

  retry.addEventListener('click', () => load());

  compose.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = compose.querySelector('button');
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      await request('POST', Object.fromEntries(new FormData(compose)));
      compose.reset();
      await load(1);
    } catch (error) {
      status.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });

  entries.addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    const entry = event.target.closest('article');
    const actions = entry.querySelector('.guestbook-actions');
    if (action === 'cancel') {
      entry.querySelector('form').remove();
      actions.hidden = false;
      actions.querySelector('button').focus();
      return;
    }
    const editing = action === 'edit';
    const form = document.querySelector('#guestbook-editor').content.firstElementChild.cloneNode(true);
    if (editing) {
      form.elements.display_name.value = entry.dataset.displayName;
      form.elements.body.value = entry.querySelector('.guestbook-text').textContent;
    } else {
      form.querySelector('.guestbook-edit-name').remove();
      form.querySelector('.guestbook-edit-body').remove();
    }
    form.querySelector('[type="submit"]').textContent = editing ? '수정 저장' : '삭제';
    actions.hidden = true;
    entry.append(form);
    (editing ? form.elements.body : form.elements.password).focus();
    form.addEventListener('submit', async submitEvent => {
      submitEvent.preventDefault();
      const buttons = form.querySelectorAll('button');
      if (buttons[0].disabled) return;
      buttons.forEach(button => { button.disabled = true; });
      const data = Object.fromEntries(new FormData(form));
      try {
        await request(editing ? 'PUT' : 'DELETE', { ...data, id: Number(entry.dataset.id) });
        if (editing) {
          setAuthor(entry, data.display_name.trim());
          entry.querySelector('.guestbook-text').textContent = data.body.trim();
          form.remove();
          actions.hidden = false;
          actions.querySelector('button').focus();
        } else {
          entry.remove();
          await load();
        }
      } catch (error) {
        form.querySelector('[role="status"]').textContent = error.message;
      } finally {
        buttons.forEach(button => { button.disabled = false; });
      }
    });
  });

  load().finally(() => { compose.querySelector('button').disabled = false; });
})();
