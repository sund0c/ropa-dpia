{{-- Perilaku form bersama (repeater, dialog, dll.); dipakai juga oleh versi offline. --}}
let repSeq = Date.now();   // indeks unik untuk baris baru dari <template>

function clearRow(row) {
    row.querySelectorAll('input[type=text], input[type=email], input[type=tel], input[type=number], input[type=date], textarea')       .forEach(el => el.value = '');
    row.querySelectorAll('input[type=checkbox]').forEach(el => el.checked = false);
    row.querySelectorAll('select').forEach(el => el.selectedIndex = 0);
    row.querySelectorAll('.error').forEach(el => el.remove());
}


function updateEmpty(rep) {
    const empty = rep.querySelector(':scope > [data-empty]');
    if (empty) empty.hidden = rep.querySelectorAll(':scope > [data-rows] > [data-row]').length > 0;
}

// Opsi "data yang dikirim" hanya menampilkan jenis data yang dicentang
function syncTransferData() {
    const selected = new Set([...document.querySelectorAll('[data-jenis]:checked')].map(c => c.value));
    document.querySelectorAll('[data-transfer-option]').forEach(label => {
        const cb = label.querySelector('input');
        label.hidden = !selected.has(cb.value);
        if (label.hidden) cb.checked = false;
    });
    document.querySelectorAll('[data-transfer-empty]').forEach(el => el.hidden = selected.size > 0);
}

document.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add) {
        const rep  = add.closest('[data-repeater]');
        const rows = rep.querySelector(':scope > [data-rows]');
        const tpl  = rep.querySelector(':scope > template[data-template]');
        let row;

        if (tpl) {
            const ph = tpl.dataset.placeholder || '__i__';
            rows.insertAdjacentHTML('beforeend', tpl.innerHTML.replaceAll(ph, String(repSeq++)));
            row = rows.lastElementChild;
        } else {
            row = rows.querySelector(':scope > [data-row]').cloneNode(true);
            clearRow(row);
            rows.appendChild(row);
        }

        syncTransferData();
        updateEmpty(rep);
        row.dispatchEvent(new CustomEvent('repeater:add', { bubbles: true }));
        row.querySelector('input:not([type=hidden]), textarea, select')?.focus();
        return;
    }

    const rm = e.target.closest('[data-remove]');
    if (rm) {
        const rep   = rm.closest('[data-repeater]');
        const row   = rm.closest('[data-row]');
        const min   = parseInt(rep.dataset.min ?? '1', 10);
        const count = rep.querySelectorAll(':scope > [data-rows] > [data-row]').length;

        if (count > min) row.remove();
        else clearRow(row);

        updateEmpty(rep);
    }
});

document.addEventListener('change', (e) => {
    if (e.target.matches('[data-jenis]')) syncTransferData();
});

// Tombol ▲ ▼: pindahkan baris satu posisi di dalam daftarnya (nomor urut ikut menyesuaikan)
document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-move]');
    if (!btn) return;
    const row = btn.closest('[data-inh-row], [data-row]');
    if (!row) return;
    const jenis = row.matches('[data-inh-row]') ? '[data-inh-row]' : '[data-row]';
    const naik  = btn.dataset.move === 'up';
    const lain  = naik ? row.previousElementSibling : row.nextElementSibling;
    if (!lain || !lain.matches(jenis)) return;
    naik ? lain.before(row) : lain.after(row);
    btn.focus();
});

// Tombol "Centang semua" / "Hapus semua centang"
document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-check-all]');
    if (!btn) return;
    const boxes = [...document.querySelectorAll(`input[name="${btn.dataset.checkAll}"]`)];
    const allOn = boxes.every(b => b.checked);
    boxes.forEach(b => b.checked = !allOn);
    btn.textContent = allOn ? 'Centang semua' : 'Hapus semua centang';
});


// Buka/tutup popup (<dialog>)
document.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-open-dialog]');
    if (opener) {
        document.getElementById(opener.dataset.openDialog)?.showModal();
        return;
    }
    const closer = e.target.closest('[data-close-dialog]');
    if (closer) closer.closest('dialog')?.close();
});

// Tutup popup setelah form cetak dikirim (PDF terbuka di tab baru)
document.addEventListener('submit', (e) => {
    if (e.target.matches('[data-close-on-submit]')) {
        setTimeout(() => e.target.closest('dialog')?.close(), 0);
    }
});

syncTransferData();
