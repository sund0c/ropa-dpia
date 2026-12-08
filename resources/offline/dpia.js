    // =====================================================================
    //  DPIA (disisipkan ke ropa-dpia.js oleh OfflineController pada penanda @dpia)
    //  Tampilan tab menyalin resources/views/dpia/tabs/*.blade.php; logika menyalin
    //  DpiaController, App\Support\MetodologiRisiko, RingkasanDpia, dan DpiaStatus.
    //  Aturan validasi diambil dari server (DpiaController::spesifikasiOffline).
    // =====================================================================
    const D = S.dpia;
    const DO = D.options;
    const DV = D.validasi;
    const DTABS = Object.keys(D.tabs);
    let dpiaTabAktif = null;
    let dpiaAwal = {};   // isian awal tombol "Kembalikan ke default" (Tab III & IX)

    const BULAN_ID = BULAN;
    const nf = (n) => angkaId(n);
    const ya = (v) => ['1', 1, true, 'true', 'on', 'yes'].includes(v);

    // ---------------------------------------------------------------- MetodologiRisiko
    function gabungRekursif(a, b) {   // array_replace_recursive
        const out = isArr(a) ? [...a] : { ...a };
        for (const [k, v] of Object.entries(b || {})) {
            out[k] = (isObj(out[k]) || isArr(out[k])) && (isObj(v) || isArr(v)) ? gabungRekursif(out[k], v) : v;
        }
        return out;
    }
    const MR = {
        KAT: D.mr.kategori,
        PUTIH: D.mr.teks_putih,
        SIKLUS: D.mr.siklus,
        nilai(tersimpan) {
            const m = gabungRekursif(klon(D.mr.default), tersimpan || {});
            for (let i = 1; i <= 5; i++) {
                m.kemungkinan[i].nama = D.mr.default.kemungkinan[i].nama;
                m.dampak[i].nama = D.mr.default.dampak[i].nama;
            }
            return m;
        },
        level(skor, m) {
            for (const i of [1, 2, 3, 4]) if (skor <= (parseInt(m.kategori_batas[i], 10) || 0)) return i;
            return 5;
        },
        /** [{id, kode, siklus, risiko, skor, level}] berurutan (ID bisa berupa angka, jadi tidak memakai objek). */
        daftarRisiko(pen) {
            const m = MR.nilai(pen?.metodologi || {});
            const inheren = pen?.inheren ?? D.mr.default_inheren;
            const hasil = [];
            let no = 0;
            for (const [s, label] of Object.entries(MR.SIKLUS)) {
                no++;
                let urut = 0;
                for (const r of Object.values((inheren || {})[s] || [])) {
                    urut++;
                    if (!filled(r?.id)) continue;
                    const skor = (parseInt(r.kemungkinan, 10) || 0) * (parseInt(r.dampak, 10) || 0);
                    hasil.push({ id: String(r.id), kode: `R${no}.${urut}`, siklus: label, risiko: r.risiko, skor, level: MR.level(skor, m) });
                }
            }
            return hasil;
        },
        warna: (lv) => MR.KAT[lv].warna,
        teks: (lv) => (MR.PUTIH.includes(lv) ? '#fff' : '#111'),
    };
    const cariRisiko = (daftar, id) => daftar.find((r) => r.id === String(id));

    // ---------------------------------------------------------------- RingkasanDpia
    const RD = {
        hitung(dpia) {
            const pen = dpia.penilaian || {};
            const m = MR.nilai(pen.metodologi || {});
            const risiko = MR.daftarRisiko(pen);
            const jawaban = dpia.kebutuhan?.jawaban || {};
            const tidak = [];
            for (const grup of Object.values(DO.penilaian)) {
                for (const [key, tanya] of Object.entries(grup.items)) if (jawaban[key] === 'tidak') tidak.push(tanya);
            }
            let inheren = null;
            for (const r of risiko) if (!inheren || r.skor > inheren.skor) inheren = r;
            let residual = null;
            for (const [rid, daftar] of Object.entries(dpia.pengendalian?.residual || {})) {
                const ri = cariRisiko(risiko, rid);
                if (!ri) continue;
                for (const res of Object.values(daftar || [])) {
                    const skor = (parseInt(res?.kemungkinan, 10) || 0) * (parseInt(res?.dampak, 10) || 0);
                    if (skor && (!residual || skor > residual.skor)) residual = { skor, level: MR.level(skor, m), kode: ri.kode, risiko: res.risiko ?? '' };
                }
            }
            return { kebutuhan_terisi: Object.keys(jawaban).length > 0, kebutuhan_tidak: tidak, inheren, residual, lembaga: dpia.rekomendasi?.lembaga_konsultasi ?? null };
        },
        usulan(h) {
            const teks = (r) => (r ? `Skor ${r.skor} (${MR.KAT[r.level].nama}) pada ${r.kode}: ${r.risiko}` : '');
            let kebutuhan = '';
            if (h.kebutuhan_terisi) {
                kebutuhan = !h.kebutuhan_tidak.length
                    ? 'Pemrosesan dinilai diperlukan dan proporsional; seluruh aspek kebutuhan dan proporsionalitas terpenuhi.'
                    : `Terdapat ${h.kebutuhan_tidak.length} aspek yang belum terpenuhi: ` + h.kebutuhan_tidak.join(' ');
            }
            return { kebutuhan, inheren: teks(h.inheren), residual: teks(h.residual) };
        },
    };

    // ---------------------------------------------------------------- DpiaController (status & aturan)
    const kodeDpia = (ropa) => 'DPIA-' + String(ropa.nomor || '').replace(/^.*?ROPA-/, '');
    const referensiRopa = (ropa) => { const v = R.versiTerakhir(ropa); return (ropa.nomor ?? '-') + (v !== null ? ` (Versi ${v})` : ''); };
    const tabWajib = (tab) => !D.opsional.includes(tab);
    const jenisRopa = (ropa) => [...(ropa.pemetaan?.jenis_umum || []), ...(ropa.pemetaan?.jenis_spesifik || [])];

    /** DpiaStatus::masalah() */
    function masalahDpia(ropa, dpia) {
        const m = [];
        if (!R.koordinatorLengkap(ropa)) m.push('Data Koordinator PPDP di RoPA Tab II belum diisi.');
        for (const [key, label] of Object.entries(D.tabs)) {
            if (D.otomatis.includes(key) || !tabWajib(key)) continue;
            if (dpia[key] === undefined) m.push(`${label} belum disimpan.`);
        }
        if (dpia.risiko !== undefined) {
            for (const key of R.indikatorAktif(ropa)) {
                if (!filled(dpia.risiko?.keterangan?.[key])) { m.push('III. Ada potensi risiko bernilai Ya tanpa keterangan (indikator di RoPA berubah). Lengkapi dan simpan ulang Tab III.'); break; }
            }
        }
        if (dpia.deskripsi !== undefined) {
            const jenis = jenisRopa(ropa);
            for (const ph of Object.values(dpia.deskripsi?.pihak || [])) {
                if (Object.values(ph?.data || []).some((x) => !jenis.includes(x))) { m.push('IV. Data yang diakses pihak tidak lagi sesuai jenis data di RoPA. Periksa dan simpan ulang Tab IV.'); break; }
            }
        }
        const pen = dpia.penilaian || {};
        luar: for (const rows of Object.values(pen.inheren || {})) {
            for (const r of Object.values(rows || [])) if (!filled(r?.id)) { m.push('VI. Simpan ulang Tab VI agar setiap risiko memiliki ID.'); break luar; }
        }
        if (dpia.pengendalian !== undefined) {
            const residual = dpia.pengendalian?.residual || {};
            const kurang = MR.daftarRisiko(pen).filter((r) => !filled(residual[r.id])).map((r) => r.kode);
            if (kurang.length) m.push(`VII. Risiko ${kurang.join(', ')} belum memiliki risiko residual. Lengkapi Tab VII.`);
        }
        return m;
    }

    /** Aturan tab: penanda dari server (__ind__, __id__, __jenis__, __tahun_min__/__tahun_max__) diganti data sesi offline. */
    function aturanDpia(tab, ropa, dpia) {
        const P = DV.penanda;
        const tahun = parseInt(hariIni().slice(0, 4), 10);
        const ctx = {
            [P.indikator]: R.indikatorAktif(ropa),
            [P.ids]: MR.daftarRisiko(dpia.penilaian || {}).map((r) => r.id),
        };
        const ganti = (prm) => prm.flatMap((x) => (x === P.jenis ? jenisRopa(ropa) : x === P.tahun_min ? [String(tahun - 1)] : x === P.tahun_max ? [String(tahun + 10)] : [x]));
        const out = {};
        const entri = Object.entries(DV.rules[tab]);
        for (let i = 0; i < entri.length;) {
            const [k] = entri[i];
            const penanda = Object.keys(ctx).find((p) => k.includes(p));
            if (!penanda) { out[k] = entri[i][1].map(([n, prm]) => [n, ganti(prm)]); i++; continue; }
            const grup = [];   // entri berurutan dengan penanda yang sama dilebarkan bersama (urutan sama dengan foreach PHP)
            while (i < entri.length && entri[i][0].includes(penanda)) grup.push(entri[i++]);
            for (const v of ctx[penanda]) for (const [kk, daftar] of grup) out[kk.replace(penanda, v)] = daftar.map(([n, prm]) => [n, ganti(prm)]);
        }
        return out;
    }

    const idAcak = () => { const a = 'abcdefghijklmnopqrstuvwxyz0123456789'; const r = new Uint32Array(10); crypto.getRandomValues(r); return [...r].map((x) => a[x % 36]).join(''); };

    /** DpiaController::dataTab() untuk Simpan dan Impor. */
    function dataTabDpia(tab, isiMentah, ctx) {
        const { ropa, dpia } = ctx;
        const d = normal(klon(isiMentah));
        const indeksAsal = {};
        const daftar = (v) => (isArr(v) ? v : isObj(v) ? Object.values(v) : []);
        const saring = (arr, ok, kunciPeta) => { const asal = []; const h = arr.filter((x, i) => { const y = ok(x); if (y) asal.push(i); return y; }); indeksAsal[kunciPeta] = asal; return h; };

        // cleanRows()
        for (const [f, kolom] of Object.entries(DV.row_fields)) {
            if (!(f in d)) continue;
            d[f] = saring(daftar(d[f]), (row) => isObj(row) && kolom.some((k) => filled(row[k])), f);
        }

        if (tab === 'penilaian') {   // cleanInheren()
            const bersih = {}, dipakai = new Set();
            for (const s of Object.keys(MR.SIKLUS)) {
                const rows = [], asal = [];
                daftar(d.inheren?.[s]).forEach((r, i) => {
                    if (!isObj(r)) return;
                    const row = { id: r.id ?? null, risiko: r.risiko ?? null, kemungkinan: r.kemungkinan ?? null, dampak: r.dampak ?? null };
                    if (!filled(row.risiko) && !filled(row.kemungkinan) && !filled(row.dampak)) return;
                    if (typeof row.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(row.id) || dipakai.has(row.id)) row.id = idAcak();
                    dipakai.add(row.id);
                    rows.push(row); asal.push(i);
                });
                if (rows.length) { bersih[s] = rows; indeksAsal[`inheren.${s}`] = asal; }
            }
            d.inheren = bersih;
        }

        if (tab === 'pengendalian') {   // cleanPengendalian()
            const ids = MR.daftarRisiko(dpia.penilaian || {}).map((r) => r.id);
            const ambilK = (r, keys) => Object.fromEntries(keys.map((k) => [k, isObj(r) ? (r[k] ?? null) : null]));
            const adaIsi = (row) => Object.values(row).some((v) => filled(v));
            const kontrol = {}, residual = {};
            for (const id of ids) {
                kontrol[id] = saring(daftar(d.kontrol?.[id]).map((r) => ambilK(r, ['langkah', 'status', 'bukti', 'jenis'])), adaIsi, `kontrol.${id}`);
                const res = daftar(d.residual?.[id]).map((r, i) => {
                    const row = ambilK(r, ['risiko', 'langkah', 'kemungkinan', 'dampak', 'keputusan']);
                    row.penanganan = row.keputusan === 'mitigasi'
                        ? daftar(isObj(r) ? r.penanganan : []).map((p) => ambilK(p, ['langkah', 'pj', 'bulan', 'tahun', 'status']))
                        : [];
                    return { row, i };
                });
                const asal = [];
                residual[id] = [];
                for (const { row, i } of res) {
                    const asalP = [];
                    row.penanganan = row.penanganan.filter((p, j) => { const ok = adaIsi(p); if (ok) asalP.push(j); return ok; });
                    const { penanganan, ...lain } = row;
                    if (!(adaIsi(lain) || penanganan.length)) continue;
                    indeksAsal[`residual.${id}.${residual[id].length}.penanganan`] = asalP;
                    residual[id].push(row); asal.push(i);
                }
                indeksAsal[`residual.${id}`] = asal;
            }
            d.kontrol = kontrol;
            d.residual = residual;
        }

        const { galat, data } = validasi(d, aturanDpia(tab, ropa, dpia), { messages: DV.messages, attributes: DV.attributes });
        if (Object.keys(galat).length) { const err = new Error('validasi'); err.galat = galat; err.indeksAsal = indeksAsal; throw err; }
        if (tab === 'rekomendasi' && data.lembaga_konsultasi === 'tidak') data.lembaga_tanggal = data.lembaga_saran = data.lembaga_tindak_lanjut = null;
        return data;
    }

    // ---------------------------------------------------------------- Komponen tampilan (components/field, readonly)
    function xField({ name, label, type = 'text', value = null, hint = null, required = false, rows = 3, attrs = '' }) {
        const ctl = type === 'textarea'
            ? `<textarea id="${e(name)}" name="${e(name)}" rows="${rows}" ${attrs}>${e(value ?? '')}</textarea>`
            : `<input id="${e(name)}" name="${e(name)}" type="${e(type)}" value="${e(value ?? '')}" ${attrs}>`;
        return `<div class="field">
    <label for="${e(name)}">${e(label)} ${required ? '<span class="req">*</span>' : ''}</label>
    ${ctl}
    ${hint ? `<small class="hint">${e(hint)}</small>` : ''}
</div>`;
    }
    function xRo(label, value, { multiline = false, hint = null } = {}) {
        return `<div class="field">
    <label>${e(label)}</label>
    ${multiline ? `<textarea rows="3" class="ro" readonly disabled>${e(value ?? '')}</textarea>` : `<input type="text" class="ro" value="${e(value ?? '')}" readonly disabled>`}
    ${hint ? `<small class="hint">${e(hint)}</small>` : ''}
</div>`;
    }
    const sel = (on) => (on ? ' selected' : '');
    const chk = (on) => (on ? ' checked' : '');
    const gaya = (lv) => `background:${MR.warna(lv)}; color:${MR.teks(lv)}`;

    // ---------------------------------------------------------------- Tab I (dpia/tabs/dokumen)
    function riwayatRow(i, row) {
        return `<div class="rep-row" data-row>
    <div class="riwayat-line">
        <span class="rep-no"></span>
        <input type="text" name="riwayat[${i}][versi]" value="${e(row.versi ?? '')}" aria-label="Versi">
        <input type="date" name="riwayat[${i}][tanggal]" value="${e(row.tanggal ?? '')}" aria-label="Tanggal">
        <input type="text" name="riwayat[${i}][deskripsi]" value="${e(row.deskripsi ?? '')}" aria-label="Deskripsi perubahan">
        <input type="text" name="riwayat[${i}][oleh]" value="${e(row.oleh ?? '')}" aria-label="Disusun/direvisi oleh">
        <button type="button" class="icon" data-remove aria-label="Hapus baris">✕</button>
    </div>
</div>`;
    }
    function tabDokumen(d, ropa) {
        const status = d.status_dokumen ?? 'draf';
        let riwayat = d.riwayat ?? [{ versi: '1.0', tanggal: hariIni(), deskripsi: 'Penyusunan awal', oleh: '' }];
        if (!riwayat.length) riwayat = [{ versi: '', tanggal: '', deskripsi: '', oleh: '' }];
        return `${xRo('Kode Dokumen', kodeDpia(ropa), { hint: 'Dibuat otomatis mengikuti Nomor RoPA sesi ini.' })}
${xRo('Nama Aktivitas Proses', ropa.aktivitas.nama_aktivitas, { hint: 'Diambil dari RoPA Tab III.' })}
${xRo('Kode Referensi RoPA', referensiRopa(ropa), { hint: 'Diambil otomatis dari RoPA Tab I (Nomor RoPA dan versi terakhir pada Riwayat Perubahan Dokumen).' })}
<div class="row">
    ${xField({ name: 'tanggal_penyusunan', label: 'Tanggal Penyusunan', type: 'date', value: d.tanggal_penyusunan ?? hariIni(), required: true })}
    ${xField({ name: 'tanggal_review', label: 'Tanggal Review Berikutnya', type: 'date', value: d.tanggal_review ?? null, required: true })}
</div>
<fieldset class="field">
    <legend>Status Dokumen <span class="req">*</span></legend>
    <div class="radios">
        ${Object.entries(DO.status).map(([k, l]) => `<label class="check"><input type="radio" name="status_dokumen" value="${e(k)}"${chk(status === k)}> ${e(l)}</label>`).join('')}
    </div>
</fieldset>
<div class="field repeater" data-repeater>
    <label>Riwayat Perubahan Dokumen <span class="req">*</span></label>
    <small class="hint">Semua kolom wajib diisi. Tanggal riwayat tidak boleh sebelum Tanggal Penyusunan.</small>
    <div class="riwayat-line riwayat-head">
        <span></span><span>Versi</span><span>Tanggal</span><span>Deskripsi Perubahan</span><span>Disusun/Direvisi oleh</span><span></span>
    </div>
    <div class="rep-rows" data-rows>${riwayat.map((r, i) => riwayatRow(i, r || {})).join('')}</div>
    <template data-template>${riwayatRow('__i__', {})}</template>
    <button type="button" class="secondary small" data-add>+ Tambah riwayat</button>
</div>`;
    }

    // ---------------------------------------------------------------- Tab II (dpia/tabs/organisasi, otomatis)
    function tabOrganisasi(ropa) {
        const o = ropa.organisasi;
        const gab = (...xs) => xs.filter(filled).join(' / ');
        return `<div class="alert ok">
    Seluruh isian bagian ini diambil otomatis dari RoPA. Untuk mengubahnya, edit di
    <a href="#organisasi">RoPA Tab II</a>.
</div>
${xRo('Nama Pemerintah Daerah', o.nama_pemda ?? null)}
${xRo('Nama Pengendali Data Pribadi', o.nama_instansi)}
${xRo('Alamat Kantor Resmi', o.alamat, { multiline: true })}
${xRo('Nomor Telepon / Email Resmi', gab(o.telepon, o.email))}
<div class="row">${xRo('Pimpinan Pengendali Data Pribadi', o.nama_pengendali)}${xRo('Jabatan', o.jabatan_pengendali ?? '-')}</div>
<div class="row">${xRo('Nama PPDP', o.nama_ppdp)}${xRo('Jabatan', o.jabatan_ppdp ?? '-')}</div>
${xRo('Kontak PPDP (Email/Telepon)', gab(o.ppdp_email, o.ppdp_hp))}
<div class="row">${xRo('Nama Koordinator PPDP', o.koordinator_nama ?? '-')}${xRo('Jabatan', o.koordinator_jabatan ?? '-')}</div>
${xRo('Kontak Koordinator PPDP (Email/Telepon)', gab(o.koordinator_email, o.koordinator_hp) || '-')}`;
    }

    // ---------------------------------------------------------------- Tab III (dpia/tabs/risiko)
    function isianAwalRisiko(ropa) {
        const p = ropa.pemetaan || {};
        const estimasi = p.estimasi_subjek ?? null;
        const spesifik = (p.jenis_spesifik || []).map((k) => R.labelJenis(k, p)).join(', ');
        const hakKurang = R.hakTidakDifasilitasi(ropa).map((k) => S.hak_singkat[k] ?? k);
        const awal = {
            pembatasan_hak: hakKurang.length ? 'Berikan alasan kenapa hak-hak berikut ini tidak difasilitasi: ' + hakKurang.join('; ') + '.' : null,
            data_spesifik: spesifik,
            skala_besar: estimasi !== null ? `Estimasi jumlah subjek data ${nf(estimasi)} orang.` : null,
        };
        return Object.fromEntries(Object.entries(awal).filter(([, v]) => filled(v)));
    }
    function tabRisiko(d, ropa) {
        const aktif = R.indikatorAktif(ropa);
        const ket = d.keterangan ?? {};
        const estimasi = ropa.pemetaan?.estimasi_subjek ?? null;
        const awal = isianAwalRisiko(ropa);
        dpiaAwal = { risiko: awal };
        const adaAwal = Object.keys(awal).length > 0;
        return `<div class="bar-default">
    <p class="hint" style="margin:0; flex:1">
        Status Ya/Tidak diambil dari <a href="#risiko">RoPA Tab VII</a>
        dan hanya bisa diubah di sana. Keterangan wajib diisi untuk setiap potensi risiko yang bernilai <strong>Ya</strong>.
    </p>
    ${adaAwal ? '<button type="button" class="secondary small" data-keterangan-default style="margin-top:0">↺ Kembalikan ke default</button>' : ''}
</div>
${adaAwal ? `<p class="hint" style="margin-top:0">
    <strong>Kembalikan ke default</strong> mengisi ulang keterangan yang punya isian otomatis dari RoPA
    (data spesifik, estimasi jumlah subjek, dan hak subjek yang tidak difasilitasi). Keterangan lain tidak diubah. Klik <strong>Simpan</strong> setelahnya.
</p>` : ''}
<div class="tabel-wrap">
    <table class="tabel-form">
        <thead><tr><th>Potensi Risiko Tinggi</th><th style="width:5.5rem; text-align:center">Ya/Tidak</th><th style="width:45%">Keterangan</th></tr></thead>
        <tbody>
        ${Object.entries(DO.risiko).map(([key, label]) => {
            const y = aktif.includes(key);
            return `<tr class="${y ? '' : 'tidak'}">
                <td>${e(label)}</td>
                <td style="text-align:center"><span class="badge ${y ? 'ya' : 'no'}">${y ? 'Ya' : 'Tidak'}</span></td>
                <td>${y
                    ? `<textarea name="keterangan[${e(key)}]" rows="3" data-keterangan="${e(key)}"${key === 'skala_besar' && estimasi !== null ? ` placeholder="Estimasi subjek data di RoPA: ${nf(estimasi)} orang"` : ''}>${e(ket[key] ?? awal[key] ?? '')}</textarea>`
                    : '<textarea rows="3" class="ro" readonly disabled>-</textarea>'}</td>
            </tr>`;
        }).join('')}
        </tbody>
    </table>
</div>`;
    }

    // ---------------------------------------------------------------- Tab IV (dpia/tabs/deskripsi)
    function pilihanJenisRopa(ropa) {
        const p = ropa.pemetaan || {};
        const dipilih = jenisRopa(ropa);
        return Object.entries({ ...DO.jenis_umum, ...DO.jenis_spesifik }).filter(([k]) => dipilih.includes(k));
    }
    function pihakRow(i, row, jenis) {
        const peran = filled(row.peran) ? row.peran : 'internal';
        return `<div class="rep-row card" data-row>
    <div class="card-head"><strong>Pihak <span class="rep-count"></span></strong><button type="button" class="icon" data-remove>✕ Hapus pihak</button></div>
    <label class="field">
        <span>Pihak <span class="req">*</span></span>
        <input type="text" name="pihak[${i}][nama]" value="${e(row.nama ?? '')}" placeholder="Contoh: Tenaga medis dan tenaga administrasi Puskesmas/RSUD">
    </label>
    <div class="row">
        <label class="field">
            <span>Peran/Kategori Pihak <span class="req">*</span></span>
            <select name="pihak[${i}][peran]">${Object.entries(DO.peran).map(([k, l]) => `<option value="${e(k)}"${sel(peran === k)}>${e(l)}</option>`).join('')}</select>
        </label>
        <div class="field">
            <span>Dalam/Luar Negeri <span class="req">*</span></span>
            <div class="radios">${Object.entries(DO.lokasi).map(([k, l]) => `<label class="check"><input type="radio" name="pihak[${i}][lokasi]" value="${e(k)}"${chk((row.lokasi ?? '') === k)}> ${e(l)}</label>`).join('')}</div>
            ${(row.lokasi ?? '') === 'luar_negeri' ? '<small class="hint">Transfer ke luar wilayah hukum Indonesia wajib memenuhi ketentuan Pasal 56 UU PDP.</small>' : ''}
        </div>
    </div>
    <div class="field">
        <span>Data yang Diakses <span class="req">*</span></span>
        <div class="checks">${jenis.map(([k, l]) => `<label class="check"><input type="checkbox" name="pihak[${i}][data][]" value="${e(k)}"${chk(Object.values(row.data || []).includes(k))}> ${e(l)}</label>`).join('')}</div>
    </div>
    <label class="field"><span>Dasar Keterlibatan <span class="req">*</span></span><textarea name="pihak[${i}][dasar]" rows="5">${e(row.dasar ?? '')}</textarea></label>
    <label class="field"><span>Keterangan</span><textarea name="pihak[${i}][keterangan]" rows="5">${e(row.keterangan ?? '')}</textarea></label>
</div>`;
    }
    function tabDeskripsi(d, ropa) {
        const a = ropa.aktivitas, p = ropa.pemetaan;
        let pihak = d.pihak ?? [];
        if (!pihak.length) pihak = [{}];
        const jenis = pilihanJenisRopa(ropa);
        const kotakJenis = (opsi, kunci) => Object.entries(opsi).map(([k, l]) => {
            const on = (p[kunci] || []).includes(k);
            const ket = on ? R.keteranganJenis(p, k) : null;
            return `<label class="check"><input type="checkbox" disabled${chk(on)}> ${e(l)}${ket ? ` <small class="hint">(${e(ket)})</small>` : ''}</label>`;
        }).join('');
        return `<h3 class="sub">1. Deskripsi Singkat Aktivitas Pemrosesan Data Pribadi</h3>
<div class="ro-box"><strong>${e(a.nama_aktivitas)}</strong>, meliputi:<ol>${(a.tahapan || []).map((t) => `<li>${e(t)}</li>`).join('')}</ol></div>
<small class="hint">Diambil dari RoPA Tab III.</small>
<h3 class="sub">2. Tujuan Pemrosesan Data Pribadi</h3>
<div class="ro-box">${nl2br(a.tujuan)}</div>
<small class="hint">Diambil dari RoPA Tab III.</small>
<h3 class="sub">3. Data Pribadi yang Diproses</h3>
${xRo('Kategori Subjek Data Pribadi', (p.kategori_subjek || []).join(', '))}
${xRo('Estimasi Jumlah Subjek Data Pribadi', nf(p.estimasi_subjek) + ' orang')}
<div class="field"><div class="checks ro">
    <label class="check"><input type="checkbox" disabled${chk(ya(p.data_anak))}> Pemrosesan melibatkan Data Pribadi Anak</label>
    <label class="check"><input type="checkbox" disabled${chk(ya(p.kelompok_rentan))}> Pemrosesan melibatkan kelompok rentan (disabilitas, lansia dan lainnya)</label>
</div></div>
<fieldset class="field"><legend>a. Data Pribadi yang bersifat spesifik</legend><div class="checks ro">${kotakJenis(DO.jenis_spesifik, 'jenis_spesifik')}</div></fieldset>
<fieldset class="field"><legend>b. Data Pribadi yang bersifat umum</legend><div class="checks ro">${kotakJenis(DO.jenis_umum, 'jenis_umum')}</div>
    <small class="hint">Seluruh isian bagian 4 diambil dari RoPA Tab IV dan hanya bisa diubah di sana.</small></fieldset>
<h3 class="sub">4. Pihak yang Terlibat dalam Pemrosesan <span class="req">*</span></h3>
<div class="field repeater" data-repeater>
    <div class="rep-rows" data-rows>${pihak.map((r, i) => pihakRow(i, r || {}, jenis)).join('')}</div>
    <template data-template>${pihakRow('__i__', {}, jenis)}</template>
    <button type="button" class="secondary small" data-add>+ Tambah pihak</button>
</div>`;
    }

    // ---------------------------------------------------------------- Tab V (dpia/tabs/kebutuhan)
    function tabKebutuhan(d) {
        const jawaban = d.jawaban ?? {}, alasan = d.alasan ?? {};
        const adaTidak = Object.values(d.jawaban || {}).includes('tidak');
        return `${adaTidak ? `<div class="alert warn">
    Terdapat jawaban <strong>Tidak</strong>. Artinya kebutuhan atau proporsionalitas pemrosesan belum
    terpenuhi sepenuhnya. Pastikan hal ini ditindaklanjuti dalam rencana mitigasi, atau pertimbangkan
    kembali ruang lingkup pemrosesan (prinsip pembatasan tujuan dan minimisasi data).
</div>` : ''}
${Object.values(DO.penilaian).map((grup) => `<h3 class="sub">${e(grup.judul)}</h3>
<div class="tabel-wrap"><table class="tabel-form">
    <thead><tr><th>Pertanyaan</th><th style="width:6.5rem">Ya/Tidak <span class="req">*</span></th><th style="width:45%">Keterangan <span class="req">*</span></th></tr></thead>
    <tbody>${Object.entries(grup.items).map(([key, tanya]) => `<tr>
        <td>${e(tanya)}</td>
        <td><div class="pilihan">${Object.entries(DO.jawaban).map(([v, l]) => `<label class="check"><input type="radio" name="jawaban[${e(key)}]" value="${e(v)}"${chk(jawaban[key] === v)}> ${e(l)}</label>`).join('')}</div></td>
        <td><textarea name="alasan[${e(key)}]" rows="3">${e(alasan[key] ?? '')}</textarea></td>
    </tr>`).join('')}</tbody>
</table></div>`).join('')}`;
    }

    // ---------------------------------------------------------------- Tab VI (dpia/tabs/penilaian)
    function inherenRow(s, i, row, m) {
        const nk = parseInt(row.kemungkinan, 10) || 0, nd = parseInt(row.dampak, 10) || 0;
        const skor = nk && nd ? nk * nd : null;
        const lv = skor ? MR.level(skor, m) : null;
        const opsi = (jenis, nilai) => '<option value="">— Pilih —</option>' + [1, 2, 3, 4, 5].map((v) => `<option value="${v}"${sel(nilai === v)}>${v} – ${e(m[jenis][v].nama)}</option>`).join('');
        return `<tr data-inh-row>
    <td><input type="hidden" name="inheren[${s}][${i}][id]" value="${e(row.id ?? '')}"></td>
    <td><textarea name="inheren[${s}][${i}][risiko]" rows="3">${e(row.risiko ?? '')}</textarea></td>
    <td><select name="inheren[${s}][${i}][kemungkinan]" data-inh-k>${opsi('kemungkinan', nk)}</select></td>
    <td><select name="inheren[${s}][${i}][dampak]" data-inh-d>${opsi('dampak', nd)}</select></td>
    <td class="skor" data-inh-skor${lv ? ` style="${gaya(lv)}"` : ''}>${skor ?? '–'}</td>
    <td class="inh-aksi">
        <button type="button" class="urut" data-move="up" title="Naikkan" aria-label="Naikkan">▲</button>
        <button type="button" class="urut" data-move="down" title="Turunkan" aria-label="Turunkan">▼</button>
        <button type="button" class="icon" data-inh-remove aria-label="Hapus risiko">✕</button>
    </td>
</tr>`;
    }
    function tabPenilaian(d) {
        const m = MR.nilai(d.metodologi || {});
        const kat = MR.KAT, batas = m.kategori_batas;
        const nama = (jenis, i, kolom) => `metodologi[${jenis}][${i}][${kolom}]`;
        const inheren = d.inheren ?? D.mr.default_inheren;
        const r5 = [1, 2, 3, 4, 5];
        return `<div id="metodologi">
    <div class="bar-default">
        <p class="hint" style="margin:0">
            Nilai di bawah ini adalah metodologi default. Ubah bila instansi Anda memakai kriteria yang berbeda,
            lalu klik <strong>Simpan tab ini</strong>.
        </p>
        <button type="button" class="secondary small" data-dpia-reset="metodologi">↺ Kembalikan ke default</button>
    </div>
    <h3 class="sub">1. Metodologi Penilaian Risiko dengan Matriks Risiko</h3>
    <div class="tabel-wrap"><table class="matriks">
        <tr><th colspan="3" rowspan="3">Matriks Risiko 5×5</th><th colspan="5">Level Dampak</th></tr>
        <tr>${r5.map((x) => `<th>${x}</th>`).join('')}</tr>
        <tr>${r5.map((x) => `<th>${e(m.dampak[x].nama)}</th>`).join('')}</tr>
        ${r5.map((k) => `<tr>${k === 1 ? '<th rowspan="5" class="vertikal"><span>Level Kemungkinan</span></th>' : ''}<th>${k}</th><th>${e(m.kemungkinan[k].nama)}</th>${r5.map((x) => { const s = k * x; return `<td data-skor="${s}" style="${gaya(MR.level(s, m))}">${s}</td>`; }).join('')}</tr>`).join('')}
    </table></div>
    <small class="hint">Angka matriks = Kemungkinan × Dampak. Warna mengikuti rentang pada tabel 2.</small>

    <h3 class="sub">2. Kategori Tingkat Risiko</h3>
    <div class="tabel-wrap"><table class="tabel-form" style="max-width:640px">
        <thead><tr><th colspan="2">Level Risiko</th><th>Rentang Besaran Risiko</th><th style="width:7rem">Warna</th></tr></thead>
        <tbody>${Object.entries(kat).map(([i, k]) => { i = +i; return `<tr>
            <td style="width:2rem">${i}</td><td>${e(k.nama)}</td>
            <td><span data-bawah="${i}">${i === 1 ? 1 : (parseInt(batas[i - 1], 10) || 0) + 1}</span> –
                ${i < 5 ? `<input type="number" class="angka" min="1" max="24" name="metodologi[kategori_batas][${i}]" value="${e(batas[i])}">` : '25'}</td>
            <td style="background:${k.warna}"></td></tr>`; }).join('')}</tbody>
    </table></div>

    <h3 class="sub">3. Skala Kemungkinan Terjadi (<em>Likelihood</em>)</h3>
    <div class="tabel-wrap"><table class="tabel-form">
        <thead><tr><th style="width:4rem">Skor</th><th style="width:32%">Level Kemungkinan</th><th>Periode Kejadian</th></tr></thead>
        <tbody>${r5.map((k) => `<tr>
            <td style="${gaya(k)}; text-align:center; font-weight:bold">${k}</td>
            <td style="${gaya(k)}; font-weight:bold">${e(m.kemungkinan[k].nama)}</td>
            <td><input type="text" name="${nama('kemungkinan', k, 'periode')}" value="${e(m.kemungkinan[k].periode)}"></td></tr>`).join('')}</tbody>
    </table></div>

    <h3 class="sub">4. Skala Dampak Kejadian (<em>Impact</em>)</h3>
    <div class="tabel-wrap"><table class="tabel-form dampak">
        <thead>
            <tr><th rowspan="2" style="width:9rem">Level Dampak</th><th rowspan="2" style="width:3rem">Skor</th><th>Dampak Finansial</th><th colspan="3">Dampak Non-Finansial</th></tr>
            <tr><th style="width:8rem">Rupiah</th><th>Reputasi</th><th>Kepatuhan Regulasi</th><th>Hukum</th></tr>
        </thead>
        <tbody>${r5.map((x) => `<tr>
            <td style="${gaya(x)}; font-weight:bold">${e(m.dampak[x].nama)}</td>
            <td style="text-align:center; font-weight:bold">${x}</td>
            <td><input type="text" name="${nama('dampak', x, 'finansial')}" value="${e(m.dampak[x].finansial)}"></td>
            ${['reputasi', 'kepatuhan', 'hukum'].map((kol) => `<td><textarea name="${nama('dampak', x, kol)}" rows="6">${e(m.dampak[x][kol])}</textarea></td>`).join('')}
        </tr>`).join('')}</tbody>
    </table></div>
</div>

<div id="inheren">
    <div class="bar-default" style="margin-top:1.75rem">
        <h3 class="sub" style="margin:0; border:0; flex:1">5. Identifikasi dan Analisis Risiko Inheren</h3>
        <button type="button" class="secondary small" data-dpia-reset="inheren">↺ Kembalikan risiko ke default</button>
    </div>
    <p class="hint">
        Siklus pemrosesan mengikuti Pasal 16 ayat (1) UU PDP dan tidak dapat diubah. Setiap siklus boleh memiliki
        lebih dari satu risiko, atau dikosongkan jika tidak relevan. Skor = Kemungkinan × Dampak.
    </p>
    <div class="tabel-wrap"><table class="tabel-form inheren">
        <thead><tr><th style="width:3rem">No.</th><th>Risiko</th><th style="width:12rem">Kemungkinan</th><th style="width:12rem">Dampak</th><th style="width:6.5rem">Skor Risiko Inheren</th><th style="width:4.5rem"></th></tr></thead>
        ${Object.entries(MR.SIKLUS).map(([s, label], n) => {
            const rows = Object.values(inheren[s] || []);
            return `<tbody data-siklus="${s}">
            <tr class="siklus-head"><td style="text-align:center"><strong>${n + 1}</strong></td><td colspan="5"><strong>${e(label)}</strong></td></tr>
            ${rows.map((r, i) => inherenRow(s, i, r || {}, m)).join('')}
            <tr class="kosong"${rows.length ? ' hidden' : ''}><td></td><td colspan="5" class="hint">Tidak ada risiko teridentifikasi pada siklus ini.</td></tr>
            <tr class="tambah"><td></td><td colspan="5"><button type="button" class="secondary small" data-inh-add>+ Tambah risiko</button></td></tr>
            <template>${inherenRow(s, '__i__', {}, m)}</template>
        </tbody>`;
        }).join('')}
    </table></div>
</div>`;
    }

    // ---------------------------------------------------------------- Tab VII (dpia/tabs/pengendalian)
    function opsiPilih(opsi, nilai, kosong = '— Pilih —') {
        return `<option value="">${kosong}</option>` + Object.entries(opsi).map(([k, l]) => `<option value="${e(k)}"${sel(String(nilai ?? '') === k)}>${e(l)}</option>`).join('');
    }
    function kontrolRow(rid, i, row) {
        const n = (k) => `kontrol[${e(rid)}][${i}][${k}]`;
        return `<div class="rep-row card" data-row>
    <div class="card-head"><strong>Langkah <span class="rep-count"></span></strong><button type="button" class="icon" data-remove>✕ Hapus</button></div>
    <label class="field"><span>Kontrol Saat Ini <span class="req">*</span></span>
        <textarea name="${n('langkah')}" rows="3" placeholder="Contoh: Role-Based Access Control pada aplikasi">${e(row.langkah ?? '')}</textarea></label>
    <div class="row3">
        <label class="field"><span>Status <span class="req">*</span></span>
            <select name="${n('status')}" data-kontrol-status>${opsiPilih(DO.status_kontrol, row.status)}</select></label>
        <label class="field"><span>Bukti Dukung
                <span class="req" data-bukti-req${(row.status ?? '') === 'aktif' ? '' : ' hidden'}>*</span>
            </span> <input type="text" name="${n('bukti')}" value="${e(row.bukti ?? '')}" placeholder="Contoh: Modul hak akses aplikasi"></label>
        <label class="field"><span>Keterangan <span class="req">*</span></span>
            <select name="${n('jenis')}">${opsiPilih(DO.jenis_kontrol, row.jenis)}</select></label>
    </div>
    <small class="hint">Tanda <span class="req">*</span> pada Bukti Dukung muncul bila status Aktif, dan kolom tersebut wajib diisi.</small>
</div>`;
    }
    function penangananRow(rid, i, j, p, tahunPilihan) {
        const n = (k) => `residual[${e(rid)}][${i}][penanganan][${j}][${k}]`;
        return `<div class="rep-row card" data-row>
    <div class="card-head"><strong>Langkah <span class="rep-count"></span></strong><button type="button" class="icon" data-remove>✕ Hapus</button></div>
    <label class="field"><span>Langkah Mitigasi yang Direncanakan <span class="req">*</span></span>
        <textarea name="${n('langkah')}" rows="3" placeholder="Contoh: Menyusun kebijakan retensi data pribadi sesuai aturan yang berlaku">${e(p.langkah ?? '')}</textarea></label>
    <div class="row3">
        <label class="field"><span>Penanggung Jawab <span class="req">*</span></span>
            <input type="text" name="${n('pj')}" value="${e(p.pj ?? '')}" placeholder="Contoh: Kepala Bidang TI"></label>
        <div class="field"><span>Target Waktu Penyelesaian <span class="req">*</span></span>
            <div class="bulan-tahun">
                <select name="${n('bulan')}" aria-label="Bulan"><option value="">Bulan</option>${BULAN_ID.map((nm, b) => `<option value="${b + 1}"${sel((parseInt(p.bulan, 10) || 0) === b + 1)}>${nm}</option>`).join('')}</select>
                <select name="${n('tahun')}" aria-label="Tahun"><option value="">Tahun</option>${tahunPilihan.map((t) => `<option value="${t}"${sel((parseInt(p.tahun, 10) || 0) === t)}>${t}</option>`).join('')}</select>
            </div></div>
        <label class="field"><span>Status <span class="req">*</span></span>
            <select name="${n('status')}">${opsiPilih(DO.status_penanganan, p.status)}</select></label>
    </div>
</div>`;
    }
    function residualRow(rid, i, row, m, tahunPilihan) {
        const nk = parseInt(row.kemungkinan, 10) || 0, nd = parseInt(row.dampak, 10) || 0;
        const mitigasi = (row.keputusan ?? '') === 'mitigasi';
        let pRows = Object.values(row.penanganan || []);
        if (!pRows.length) pRows = [{}];
        const n = (k) => `residual[${e(rid)}][${i}][${k}]`;
        const opsiSkala = (jenis, nilai) => '<option value="">— Pilih —</option>' + [1, 2, 3, 4, 5].map((v) => `<option value="${v}"${sel(nilai === v)}>${v} – ${e(m[jenis][v].nama)}</option>`).join('');
        return `<div class="rep-row card" data-row data-res>
    <div class="card-head"><strong>Risiko Residual <span class="rep-count"></span></strong><button type="button" class="icon" data-remove>✕ Hapus</button></div>
    <label class="field"><span>Risiko Residual <span class="req">*</span></span>
        <textarea name="${n('risiko')}" rows="3" placeholder="Contoh: Tidak ada kebijakan retensi">${e(row.risiko ?? '')}</textarea></label>
    <label class="field"><span>Langkah Mitigasi <span class="req">*</span></span>
        <textarea name="${n('langkah')}" rows="3" placeholder="Contoh: Draf Kebijakan PDP">${e(row.langkah ?? '')}</textarea></label>
    <div class="row3">
        <label class="field"><span>Kemungkinan (Residual) <span class="req">*</span></span><select name="${n('kemungkinan')}" data-res-k>${opsiSkala('kemungkinan', nk)}</select></label>
        <label class="field"><span>Dampak (Residual) <span class="req">*</span></span><select name="${n('dampak')}" data-res-d>${opsiSkala('dampak', nd)}</select></label>
        <label class="field"><span>Keputusan <span class="req">*</span></span><select name="${n('keputusan')}" data-res-keputusan>${opsiPilih(DO.keputusan, row.keputusan)}</select></label>
    </div>
    <div class="skor-baris">Skor Risiko Residual: <span class="skor-badge" data-res-skor>–</span></div>
    <small class="hint" data-res-warn hidden style="color:#b45309">
        Skor residual lebih tinggi dari skor inheren. Periksa kembali penilaian atau langkah mitigasinya.
    </small>
    <div class="penanganan" data-penanganan${mitigasi ? '' : ' hidden'}>
        <h5 class="sub5">3. Langkah Penanganan Risiko</h5>
        <div class="field repeater" data-repeater>
            <div class="rep-rows" data-rows>${pRows.map((p, j) => penangananRow(rid, i, j, p || {}, tahunPilihan)).join('')}</div>
            <template data-template data-placeholder="__j__">${penangananRow(rid, i, '__j__', {}, tahunPilihan)}</template>
            <button type="button" class="secondary small" data-add>+ Tambah langkah penanganan</button>
        </div>
    </div>
</div>`;
    }
    function tabPengendalian(d, dpia) {
        const pen = dpia.penilaian || {};
        const m = MR.nilai(pen.metodologi || {});
        const risiko = MR.daftarRisiko(pen);
        const th = parseInt(hariIni().slice(0, 4), 10);
        const tahunPilihan = Array.from({ length: 7 }, (_, k) => th - 1 + k);
        const kontrolAll = d.kontrol ?? {}, residualAll = d.residual ?? {};
        return `<div id="pengendalian" data-batas='${e(JSON.stringify(m.kategori_batas))}'>
    ${!risiko.length ? '<div class="alert warn">Belum ada risiko inheren. Isi dan simpan dulu <a href="#dpia/penilaian">Tab VI bagian 5</a>.</div>' : ''}
    <p class="hint" style="margin-top:0">
        Setiap risiko dari Tab VI bagian 5 ditampilkan di bawah. Untuk masing-masing risiko, isi langkah pengendalian
        yang sudah ada, lalu nilai risiko residualnya dan tentukan keputusan penanganannya. Langkah penanganan (bagian
        3)
        muncul bila keputusannya <strong>Mitigasi</strong>.
    </p>
    ${risiko.map((r) => {
        const kontrolRisk = Object.values(kontrolAll[r.id] || []);
        let residualRisk = Object.values(residualAll[r.id] || []);
        if (!residualRisk.length) residualRisk = [{}];
        return `<section class="risk-block" data-risk data-skor="${r.skor}">
        <div class="risk-head">
            <span class="risk-kode">${e(r.kode)}</span>
            <div class="risk-teks"><small class="hint">${e(r.siklus)}</small><div>${e(r.risiko)}</div></div>
            <div class="risk-skor"><small>Skor inheren</small><span class="skor-badge" style="${gaya(r.level)}">${r.skor}</span></div>
        </div>
        <h4 class="sub4">1. Langkah Pengendalian</h4>
        <div class="field repeater" data-repeater data-min="0">
            <div class="rep-rows" data-rows>${kontrolRisk.map((row, i) => kontrolRow(r.id, i, row || {})).join('')}</div>
            <p class="hint" data-empty${kontrolRisk.length ? ' hidden' : ''}>Belum ada langkah pengendalian untuk risiko ini.</p>
            <template data-template>${kontrolRow(r.id, '__i__', {})}</template>
            <button type="button" class="secondary small" data-add>+ Tambah langkah pengendalian</button>
        </div>
        <h4 class="sub4">2. Risiko Residual dan Keputusan Penanganan</h4>
        <div class="field repeater" data-repeater>
            <div class="rep-rows" data-rows>${residualRisk.map((row, i) => residualRow(r.id, i, row || {}, m, tahunPilihan)).join('')}</div>
            <template data-template>${residualRow(r.id, '__i__', {}, m, tahunPilihan)}</template>
            <button type="button" class="secondary small" data-add>+ Tambah risiko residual</button>
        </div>
    </section>`;
    }).join('')}
</div>`;
    }
    /** Skrip view pengendalian: skor residual, peringatan, dan tampil/sembunyi langkah penanganan. */
    function initResidual(card) {
        const root = card.closest('#pengendalian');
        const batas = JSON.parse(root.dataset.batas);
        const inheren = parseInt(card.closest('[data-risk]').dataset.skor, 10);
        const k = parseInt(card.querySelector('[data-res-k]').value, 10);
        const dd = parseInt(card.querySelector('[data-res-d]').value, 10);
        const residual = !isNaN(k) && !isNaN(dd) ? k * dd : null;
        const el = card.querySelector('[data-res-skor]');
        if (!residual) { el.textContent = '–'; el.style.background = ''; el.style.color = ''; }
        else { const lv = MR.level(residual, { kategori_batas: batas }); el.textContent = residual; el.style.background = MR.warna(lv); el.style.color = MR.teks(lv); }
        card.querySelector('[data-res-warn]').hidden = !(residual && residual > inheren);
        card.querySelector('[data-penanganan]').hidden = card.querySelector('[data-res-keputusan]').value !== 'mitigasi';
    }

    // ---------------------------------------------------------------- Tab VIII (dpia/tabs/rekomendasi)
    function tabRekomendasi(d, ropa, dpia) {
        const pen = dpia.penilaian || {};
        const m = MR.nilai(pen.metodologi || {});
        const risiko = MR.daftarRisiko(pen);
        const wajib = tabWajib('rekomendasi');
        const masihTinggi = [];
        for (const [rid, daftar] of Object.entries(dpia.pengendalian?.residual || {})) {
            const ri = cariRisiko(risiko, rid);
            if (!ri) continue;
            for (const res of Object.values(daftar || [])) {
                const skor = (parseInt(res?.kemungkinan, 10) || 0) * (parseInt(res?.dampak, 10) || 0);
                if (skor && MR.level(skor, m) >= 4) { masihTinggi.push(ri.kode); break; }
            }
        }
        const konsultasi = d.lembaga_konsultasi ?? null;
        return `${!wajib ? '<div class="alert warn">Sementara (tahap review): Tab VIII boleh dikosongkan atau belum disimpan; DPIA tetap dapat diekspor ke PDF.</div>' : ''}
<h3 class="sub">A. Rekomendasi dengan PPDP</h3>
${xRo('Nama PPDP', ropa.organisasi.nama_ppdp, { hint: 'Diambil dari RoPA Tab II.' })}
${xField({ name: 'ppdp_tanggal', label: 'Tanggal Rekomendasi PPDP', type: 'date', value: d.ppdp_tanggal ?? null, required: wajib })}
${xField({ name: 'ppdp_saran', label: 'Saran/Rekomendasi PPDP', type: 'textarea', rows: 10, value: d.ppdp_saran ?? null, required: wajib })}
${xField({ name: 'ppdp_tindak_lanjut', label: 'Tindak Lanjut atas Saran PPDP', type: 'textarea', rows: 10, value: d.ppdp_tindak_lanjut ?? null, required: wajib })}
<h3 class="sub">B. Rekomendasi dengan Lembaga</h3>
<div class="alert warn">
    Konsultasi ke Lembaga diperlukan jika terdapat kondisi:
    <ul style="margin:.4rem 0 0">
        <li>Pemrosesan berpotensi menimbulkan kerugian materiil dan/atau imateriil signifikan pada Subjek Data Pribadi yang belum sepenuhnya dapat dimitigasi; dan/atau</li>
        <li>Tidak tersedia langkah mitigasi yang memadai terhadap risiko yang teridentifikasi.</li>
    </ul>
</div>
${masihTinggi.length ? `<div class="alert err">
    Berdasarkan Tab VII, risiko residual <strong>${e(masihTinggi.join(', '))}</strong> masih berada pada level
    Tinggi/Sangat Tinggi. Konsultasi dengan Lembaga sangat disarankan.
</div>` : ''}
<fieldset class="field">
    <legend>Apakah konsultasi dengan Lembaga dilakukan? ${wajib ? '<span class="req">*</span>' : ''}</legend>
    <div class="radios">
        <label class="check"><input type="radio" name="lembaga_konsultasi" value="ya" data-lembaga-toggle${chk(konsultasi === 'ya')}> Ya, konsultasi dilakukan</label>
        <label class="check"><input type="radio" name="lembaga_konsultasi" value="tidak" data-lembaga-toggle${chk(konsultasi === 'tidak')}> Tidak diperlukan</label>
    </div>
</fieldset>
<div data-lembaga${konsultasi !== 'ya' ? ' hidden' : ''}>
    ${xField({ name: 'lembaga_tanggal', label: 'Tanggal Rekomendasi Lembaga', type: 'date', value: d.lembaga_tanggal ?? null, required: wajib })}
    ${xField({ name: 'lembaga_saran', label: 'Saran/Rekomendasi Lembaga', type: 'textarea', rows: 10, value: d.lembaga_saran ?? null, required: wajib })}
    ${xField({ name: 'lembaga_tindak_lanjut', label: 'Tindak Lanjut atas Saran Lembaga', type: 'textarea', rows: 10, value: d.lembaga_tindak_lanjut ?? null, required: wajib })}
</div>`;
    }

    // ---------------------------------------------------------------- Tab IX (dpia/tabs/kesimpulan)
    function tabKesimpulan(d, dpia) {
        const h = RD.hitung(dpia), u = RD.usulan(h);
        dpiaAwal = { ringkasan: u };
        const wajib = tabWajib('kesimpulan');
        const ringkasan = d.ringkasan ?? {};
        const efek = d.efektivitas ?? null, kep = d.keputusan_akhir ?? null;
        const aspek = { kebutuhan: 'Kebutuhan dan Proporsionalitas', inheren: 'Risiko Inheren (Sebelum Mitigasi) Tertinggi', residual: 'Risiko Residual (Setelah Mitigasi) Tertinggi' };
        const residualTinggi = h.residual && h.residual.level >= 4;
        const namaLevel = (r) => (r ? MR.KAT[r.level].nama : null);
        return `${!wajib ? '<div class="alert warn">Sementara (tahap review): Tab IX boleh dikosongkan atau belum disimpan; DPIA tetap dapat diekspor ke PDF.</div>' : ''}
<div class="bar-default" style="display:flex; align-items:center; gap:1rem; flex-wrap:wrap">
    <h3 class="sub" style="margin:0; border:0; flex:1">1. Ringkasan Penilaian</h3>
    <button type="button" class="secondary small" data-ringkasan-default style="margin-top:0">↺ Kembalikan ke default</button>
</div>
<p class="hint">
    Kolom kesimpulan terisi awal dari hasil Tab V–VII bila belum pernah disimpan. Sesuaikan narasinya bila perlu.
    Tombol <strong>Kembalikan ke default</strong> mengisi ulang ketiga kolom dari data Tab V–VII yang sudah disimpan;
    klik <strong>Simpan</strong> setelahnya untuk menyimpan.
</p>
<div class="tabel-wrap"><table class="tabel-form">
    <thead><tr><th style="width:32%">Aspek</th><th>Kesimpulan ${wajib ? '<span class="req">*</span>' : ''}</th></tr></thead>
    <tbody>
        ${Object.entries(aspek).map(([key, label]) => `<tr><td>${e(label)}</td><td><textarea name="ringkasan[${key}]" rows="5" data-ringkasan="${key}">${e(ringkasan[key] ?? u[key])}</textarea></td></tr>`).join('')}
        <tr><td>Efektivitas Langkah Mitigasi</td><td>
            <div class="radios">${Object.entries(DO.efektivitas).map(([k, l]) => `<label class="check"><input type="radio" name="efektivitas" value="${e(k)}"${chk(efek === k)}> ${e(l)}</label>`).join('')}</div>
            ${h.inheren && h.residual ? `<small class="hint">
                Skor tertinggi sebelum mitigasi ${h.inheren.skor} (${e(namaLevel(h.inheren))}),
                setelah mitigasi ${h.residual.skor} (${e(namaLevel(h.residual))}).
            </small>` : ''}
        </td></tr>
    </tbody>
</table></div>
<h3 class="sub">2. Keputusan Akhir Pemrosesan ${wajib ? '<span class="req">*</span>' : ''}</h3>
<div class="checks">
    ${Object.entries(DO.keputusan_akhir).map(([k, l]) => `<label class="check">
        <input type="radio" name="keputusan_akhir" value="${e(k)}"${chk(kep === k)}>
        <span>${e(l)}${k === 'lanjut' && residualTinggi ? `<br><small style="color:#b45309">Perhatian: risiko residual tertinggi (${e(h.residual.kode)}) masih level ${e(namaLevel(h.residual))}.</small>` : ''}${k === 'tunda' && h.lembaga !== 'ya' ? `<br><small style="color:#b45309">Perhatian: di Tab VIII konsultasi dengan Lembaga ${h.lembaga === 'tidak' ? 'dinyatakan tidak dilakukan' : 'belum diisi'}.</small>` : ''}</span>
    </label>`).join('')}
</div>
${xField({ name: 'catatan', label: 'Catatan Tambahan', type: 'textarea', rows: 5, value: d.catatan ?? null, attrs: 'style="margin-top:1rem"' })}
<style>
    .ringkasan-publik-info { margin: 0 0 1rem; padding: .75rem 1rem; background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 8px; font-size: .9rem; line-height: 1.5; }
    .ringkasan-publik-info .peringatan { margin-top: .5rem !important; padding: .55rem .75rem; background: #fef3c7; border-left: 4px solid #d97706; border-radius: 0 6px 6px 0; color: #78350f; }
</style>
<h3 class="sub">3. Ringkasan Publik</h3>
<div class="ringkasan-publik-info">
    <p style="margin:0 0 .4rem">
        <strong>Ringkasan Publik</strong> adalah versi singkat DPIA yang boleh dibaca masyarakat, sebagai wujud
        transparansi pemrosesan data pribadi. Isinya menjelaskan dengan bahasa sederhana:
    </p>
    <ul style="margin:0 0 .4rem; padding-left:1.2rem">
        <li>layanan apa ini dan untuk apa data pribadi diproses;</li>
        <li>data pribadi apa saja yang dikumpulkan dan dari siapa;</li>
        <li>dasar pemrosesan dan berapa lama data disimpan;</li>
        <li>dengan siapa data dibagikan (bila ada), secara umum;</li>
        <li>hak subjek data dan cara menghubungi instansi untuk menggunakannya;</li>
        <li>pernyataan umum bahwa instansi telah menilai dampak dan menerapkan pengamanan yang memadai.</li>
    </ul>
    <p class="peringatan" style="margin:0">
        <strong>⚠ Perhatian:</strong> jangan mencantumkan informasi yang berpotensi menjadi ancaman bagi data pribadi
        yang diproses, misalnya rincian kendali keamanan dan teknologi yang dipakai, alamat server/IP, celah atau
        risiko yang teridentifikasi, skor risiko, rencana tindak lanjut, nama atau kontak pribadi petugas, maupun
        data pribadi itu sendiri. Cukup nyatakan secara umum, misalnya <em>"data dilindungi dengan pengamanan teknis
        dan organisasional yang sesuai"</em>.
    </p>
</div>
${xField({ name: 'ringkasan_publik', label: 'Ringkasan Publik', type: 'textarea', rows: 10, value: d.ringkasan_publik ?? null, hint: 'Teks ini dicetak apa adanya pada PDF.', attrs: 'maxlength="5000"' })}`;
    }

    // ---------------------------------------------------------------- Halaman DPIA (dpia/form)
    function renderTabDpia(tab, ropa, dpia) {
        const d = dpia[tab] ?? {};
        switch (tab) {
            case 'dokumen': return tabDokumen(d, ropa);
            case 'organisasi': return tabOrganisasi(ropa);
            case 'risiko': return tabRisiko(d, ropa);
            case 'deskripsi': return tabDeskripsi(d, ropa);
            case 'kebutuhan': return tabKebutuhan(d);
            case 'penilaian': return tabPenilaian(d);
            case 'pengendalian': return tabPengendalian(d, dpia);
            case 'rekomendasi': return tabRekomendasi(d, ropa, dpia);
            case 'kesimpulan': return tabKesimpulan(d, dpia);
        }
        return '';
    }

    const dpiaState = () => (isObj(state.dpia) ? state.dpia : {});
    function galatAtasDpia(teks) {
        document.querySelector('[data-dpia-galat-atas]').innerHTML = teks ? `<div class="alert err">${e(teks)}</div>` : '';
    }

    /** DpiaController::guard() */
    function bukaDpia(tab, simpanPesan) {
        const ropa = state.ropa;
        if (!R.lengkap(ropa)) { tampilkanTab(TABS[0]); galatAtas('Lengkapi seluruh tab RoPA terlebih dahulu.'); return; }
        if (!R.wajibDpia(ropa)) { tampilkanTab('risiko'); galatAtas('Tidak ada indikator risiko tinggi, DPIA tidak diwajibkan untuk aktivitas ini.'); return; }
        if (!DTABS.includes(tab)) tab = DTABS[0];
        dpiaTabAktif = tab;
        tampilkanModul('dpia');
        if (!simpanPesan) pesan('', '');
        galatAtas('');
        galatAtasDpia('');
        const dpia = dpiaState();

        document.querySelector('[data-dpia-kode]').textContent = kodeDpia(ropa);
        document.querySelector('[data-dpia-referensi]').textContent = referensiRopa(ropa);
        document.querySelector('[data-dpia-diperbarui]').textContent = dpia.diperbarui ? tglIso(dpia.diperbarui) : '-';
        document.querySelectorAll('[data-dpia-tab]').forEach((a) => a.classList.toggle('active', a.dataset.dpiaTab === tab));

        const panel = document.querySelector('[data-dpia-panel]');
        panel.innerHTML = D.otomatis.includes(tab)
            ? renderTabDpia(tab, ropa, dpia)
            : `<form data-dpia-form="${tab}" novalidate>${renderTabDpia(tab, ropa, dpia)}<div class="actions"><button type="submit">Simpan tab ini</button></div></form>`;
        panel.querySelectorAll('[data-repeater]').forEach(updateEmpty);
        panel.querySelectorAll('[data-res]').forEach(initResidual);

        perbaruiStatusDpia();
        perbaruiKepala();
        if (location.hash !== `#dpia/${tab}`) history.replaceState(null, '', `#dpia/${tab}`);
    }

    function perbaruiStatusDpia() {
        const m = masalahDpia(state.ropa, dpiaState());
        document.querySelector('[data-status-dpia]').innerHTML = !m.length
            ? '<span style="display:inline-flex;gap:.5rem;flex-wrap:wrap"><button type="button" class="btn-garis" data-kebijakan>Kebijakan Privasi</button><button type="button" class="btn-hijau" data-open-dialog="dialog-pdf-dpia">Export PDF RoPA / DPIA</button></span>'
            : `<strong>DPIA belum dapat diekspor:</strong><ul>${m.map((x) => `<li>${e(x)}</li>`).join('')}</ul>`;
    }

    /** DpiaController::save() */
    function simpanTabDpia(tab, form) {
        const { data: isi, peta } = kumpulkan(form);
        let data;
        try { data = dataTabDpia(tab, isi, { ropa: state.ropa, dpia: dpiaState() }); }
        catch (err) {
            if (!err.galat) throw err;
            galatAtasDpia('Periksa kembali isian yang ditandai merah.');
            tampilkanGalat(form, err.galat, peta, err.indeksAsal || {});
            return;
        }
        const dpia = dpiaState();
        dpia[tab] = data;
        dpia.diperbarui = sekarangIso();
        const urut = {};
        for (const k of [...DTABS, 'diperbarui']) if (dpia[k] !== undefined) urut[k] = dpia[k];
        for (const [k, v] of Object.entries(dpia)) if (!(k in urut)) urut[k] = v;
        state.dpia = urut;
        tulis();

        const i = DTABS.indexOf(tab);
        const next = DTABS.slice(i + 1).find((k) => !D.otomatis.includes(k)) || tab;
        pesan('ok', D.tabs[tab] + ' tersimpan.' + (next !== tab ? ' Silakan lanjutkan ' + D.tabs[next] + '.' : ''));
        bukaDpia(next, true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // ---------------------------------------------------------------- Interaksi (pengganti skrip di view DPIA)
    document.addEventListener('click', (ev) => {
        const t = ev.target;
        const tabLink = t.closest('[data-dpia-tab]');
        if (tabLink) { ev.preventDefault(); bukaDpia(tabLink.dataset.dpiaTab); window.scrollTo({ top: 0 }); return; }

        if (t.closest('[data-keterangan-default]')) {
            if (!confirm('Isi ulang keterangan dari data RoPA? Keterangan data spesifik dan skala besar yang sudah Anda ubah akan diganti.')) return;
            document.querySelectorAll('[data-keterangan]').forEach((x) => { if (dpiaAwal.risiko?.[x.dataset.keterangan] !== undefined) x.value = dpiaAwal.risiko[x.dataset.keterangan]; });
            return;
        }
        if (t.closest('[data-ringkasan-default]')) {
            if (!confirm('Isi ulang Ringkasan Penilaian dari data Tab V–VII? Perubahan yang Anda ketik di ketiga kolom akan diganti.')) return;
            document.querySelectorAll('[data-ringkasan]').forEach((x) => { x.value = dpiaAwal.ringkasan?.[x.dataset.ringkasan] ?? ''; });
            return;
        }
        const reset = t.closest('[data-dpia-reset]');
        if (reset) {   // DpiaController::resetMetodologi() / resetInheren()
            const jenis = reset.dataset.dpiaReset;
            const tanya = jenis === 'metodologi'
                ? 'Kembalikan seluruh metodologi ke nilai default? Perubahan yang sudah disimpan akan hilang.'
                : 'Kembalikan daftar risiko inheren ke contoh default? Risiko yang sudah disimpan akan hilang.';
            if (!confirm(tanya)) return;
            const dpia = dpiaState();
            if (dpia.penilaian) delete dpia.penilaian[jenis];
            state.dpia = dpia;
            tulis();
            pesan('ok', jenis === 'metodologi' ? 'Metodologi penilaian risiko dikembalikan ke nilai default.' : 'Daftar risiko inheren dikembalikan ke nilai default.');
            bukaDpia('penilaian', true);
            return;
        }
        const add = t.closest('[data-inh-add]');
        if (add) {
            const tbody = add.closest('tbody');
            const ref = tbody.querySelector('tr.kosong');
            ref.insertAdjacentHTML('beforebegin', tbody.querySelector('template').innerHTML.replaceAll('__i__', String(repSeq++)));
            tbody.querySelector('tr.kosong').hidden = tbody.querySelectorAll('[data-inh-row]').length > 0;
            ref.previousElementSibling.querySelector('textarea').focus();
            return;
        }
        const rm = t.closest('[data-inh-remove]');
        if (rm) {
            const tbody = rm.closest('tbody');
            rm.closest('tr').remove();
            tbody.querySelector('tr.kosong').hidden = tbody.querySelectorAll('[data-inh-row]').length > 0;
        }
    });

    /** Skrip view penilaian: warna matriks, batas bawah, dan skor risiko inheren mengikuti batas kategori. */
    function warnaiPenilaian(root) {
        const b = [1, 2, 3, 4].map((i) => parseInt(root.querySelector(`[name="metodologi[kategori_batas][${i}]"]`)?.value, 10));
        const lv = (skor) => { for (let i = 0; i < 4; i++) if (!isNaN(b[i]) && skor <= b[i]) return i + 1; return 5; };
        const warnai = (el, l) => { el.style.background = MR.warna(l); el.style.color = MR.teks(l); };
        root.querySelectorAll('[data-skor]').forEach((td) => warnai(td, lv(parseInt(td.dataset.skor, 10))));
        root.querySelectorAll('[data-bawah]').forEach((el) => { const i = parseInt(el.dataset.bawah, 10); el.textContent = i === 1 ? 1 : (isNaN(b[i - 2]) ? '?' : b[i - 2] + 1); });
        root.querySelectorAll('[data-inh-row]').forEach((tr) => hitungInheren(tr, lv));
    }
    function hitungInheren(tr, lv) {
        const k = parseInt(tr.querySelector('[data-inh-k]').value, 10), d = parseInt(tr.querySelector('[data-inh-d]').value, 10);
        const cell = tr.querySelector('[data-inh-skor]');
        if (isNaN(k) || isNaN(d)) { cell.textContent = '–'; cell.style.background = ''; cell.style.color = ''; return; }
        const skor = k * d, l = lv(skor);
        cell.textContent = skor; cell.style.background = MR.warna(l); cell.style.color = MR.teks(l);
    }
    document.addEventListener('input', (ev) => {
        if ((ev.target.name || '').includes('[kategori_batas]')) warnaiPenilaian(ev.target.closest('form'));
    });
    document.addEventListener('change', (ev) => {
        const t = ev.target;
        if (t.matches('[data-inh-k], [data-inh-d]')) { warnaiPenilaian(t.closest('form')); return; }
        const card = t.closest('[data-res]');
        if (card) initResidual(card);
        if (t.matches('[data-kontrol-status]')) { const req = t.closest('[data-row]').querySelector('[data-bukti-req]'); if (req) req.hidden = t.value !== 'aktif'; }
        if (t.matches('[data-lembaga-toggle]')) { const box = document.querySelector('[data-lembaga]'); if (box) box.hidden = t.value !== 'ya'; }
    });
    document.addEventListener('repeater:add', (ev) => { if (ev.target.matches?.('[data-res]')) initResidual(ev.target); });
    document.addEventListener('submit', (ev) => {
        const f = ev.target;
        if (f.matches('form[data-dpia-form]')) { ev.preventDefault(); simpanTabDpia(f.dataset.dpiaForm, f); }
    });

    // =====================================================================
    //  PDF DPIA (dpia/pdf.blade.php) & Kebijakan Privasi (kebijakan/pdf.blade.php)
    // =====================================================================
    const uPdf = (t) => e(t).replace(/≤/g, '<span class="dv">≤</span>').replace(/≥/g, '<span class="dv">≥</span>');
    const mlPdf = (t) => uPdf(t).replace(/(\r\n|\n\r|\r|\n)/g, '<br />$1');
    const isiPdf = (t) => (filled(t) ? mlPdf(t) : '-');
    const kotak = (on) => `<span class="kotak">${on ? '&#9746;' : '&#9744;'}</span>`;
    const warnaSel = (lv) => `background:${MR.warna(lv)};color:${MR.PUTIH.includes(lv) ? '#fff' : '#000'}`;
    const bulanTh = (b, t) => `${BULAN_ID[(parseInt(b, 10) || 1) - 1]} ${parseInt(t, 10)}`;

    function isiDpiaPdf(ropa, dpia, cakupan, pengesahan) {
        const dok = dpia.dokumen, o = ropa.organisasi, a = ropa.aktivitas, p = ropa.pemetaan;
        const rs = dpia.risiko || {}, ds = dpia.deskripsi, kb = dpia.kebutuhan, pn = dpia.penilaian, pg = dpia.pengendalian;
        const rk = dpia.rekomendasi || {}, ks = dpia.kesimpulan || {};
        const m = MR.nilai(pn.metodologi || {});
        const inheren = pn.inheren ?? D.mr.default_inheren;
        const L = DO;
        const indikator = R.indikatorAktif(ropa);
        const bawah = (i) => (i === 1 ? 1 : (parseInt(m.kategori_batas[i - 1], 10) || 0) + 1);
        const atas = (i) => (i === 5 ? 25 : parseInt(m.kategori_batas[i], 10) || 0);
        const bagian = (t) => t.replace(/Bagian VIII/g, 'Bagian G').replace(/Bagian VII/g, 'Bagian F');
        const jenisLbl = { ...L.jenis_umum, ...L.jenis_spesifik };
        const tr = (k, v) => `<tr><td class="k">${k}</td><td>${v}</td></tr>`;
        const gab = (...xs) => xs.filter(filled).join(' / ');

        const risikoList = MR.daftarRisiko(pn);
        const kontrolRows = [], residualRows = [], penangananRows = [];
        for (const r of risikoList) {
            for (const k of Object.values(pg.kontrol?.[r.id] || [])) kontrolRows.push({ kode: r.kode, ...k });
            for (const res of Object.values(pg.residual?.[r.id] || [])) {
                const skor = (parseInt(res.kemungkinan, 10) || 0) * (parseInt(res.dampak, 10) || 0);
                residualRows.push({ kode: r.kode, inh: r.skor, inh_lv: r.level, skor, lv: MR.level(skor, m), ...res });
                for (const pp of Object.values(res.penanganan || [])) penangananRows.push({ kode: r.kode, ...pp });
            }
        }
        const tahun = String(dok.tanggal_penyusunan).slice(0, 4);
        let html = '';

        if (cakupan !== 'dpia') html += `<div class="dok-ropa">${isiRopaPdf(ropa, pengesahan)}</div>`;
        if (cakupan === 'ropa') return html;
        if (cakupan === 'keduanya') html += '<div style="page-break-before: always;"></div>';

        html += `
<div class="sampul">
    <div class="judul">DATA PROTECTION IMPACT ASSESSMENT (DPIA)</div>
    <div class="instansi">${e(String(o.nama_instansi).toLocaleUpperCase('id'))}</div>
    <div class="tahun">TAHUN ${e(tahun)}</div>
</div>
<table class="kv">
    ${tr('Kode Dokumen', e(kodeDpia(ropa)))}
    ${tr('Nama Aktivitas Proses', e(a.nama_aktivitas))}
    ${tr('Kode Referensi RoPA', e(referensiRopa(ropa)))}
    ${tr('Tanggal Penyusunan', tglYmd(dok.tanggal_penyusunan))}
    ${tr('Tanggal Review Berikutnya', tglYmd(dok.tanggal_review))}
    ${tr('Status Dokumen', Object.entries(L.status).map(([k, l]) => `${kotak(dok.status_dokumen === k)} ${e(l)}&nbsp;&nbsp;&nbsp;`).join(''))}
</table>
<h3>Riwayat Perubahan Dokumen</h3>
<table class="grid">
    <tr><th style="width:12%">Versi</th><th style="width:22%">Tanggal</th><th>Deskripsi Perubahan</th><th style="width:26%">Disusun/Direvisi oleh</th></tr>
    ${(dok.riwayat || []).map((rw) => `<tr><td class="c">${e(rw.versi)}</td><td>${tglYmd(rw.tanggal)}</td><td>${filled(rw.deskripsi) ? e(rw.deskripsi) : '-'}</td><td>${filled(rw.oleh) ? e(rw.oleh) : '-'}</td></tr>`).join('')}
</table>

<h2 class="halaman-baru">A. INFORMASI ORGANISASI</h2>
<table class="kv">
    ${tr('Nama Pemerintah Daerah', e(R.namaPemda(o)))}
    ${tr('Nama Pengendali Data Pribadi', e(o.nama_instansi))}
    ${tr('Alamat Kantor Resmi', mlPdf(o.alamat))}
    ${tr('Nomor Telepon / Email Resmi', e(gab(o.telepon, o.email)))}
    ${tr('Pimpinan Pengendali Data Pribadi', e(o.nama_pengendali))}
    ${tr('Nama PPDP', e(o.nama_ppdp))}
    ${tr('Kontak PPDP (Email/Telepon)', e(gab(o.ppdp_email, o.ppdp_hp)))}
    ${tr('Nama Koordinator PPDP', e(o.koordinator_nama ?? '-'))}
    ${tr('Kontak Koordinator PPDP (Email/Telepon)', e(gab(o.koordinator_email, o.koordinator_hp) || '-'))}
</table>

<h2 class="halaman-baru">B. ANALISIS POTENSI RISIKO TINGGI</h2>
<table class="grid">
    <tr><th>Potensi Risiko Tinggi</th><th class="c" style="width:12%">Ya/Tidak</th><th style="width:38%">Keterangan</th></tr>
    ${Object.entries(L.risiko).map(([key, label]) => { const y = indikator.includes(key); return `<tr><td>${e(label)}</td><td class="c">${y ? 'Ya' : 'Tidak'}</td><td>${y ? mlPdf(rs.keterangan?.[key] ?? '-') : '-'}</td></tr>`; }).join('')}
</table>

<h2 class="halaman-baru">C. DESKRIPSI PEMROSESAN DATA PRIBADI</h2>
<h3>1. Deskripsi Singkat Aktivitas Pemrosesan Data Pribadi</h3>
<div>${e(a.nama_aktivitas)}, meliputi:</div>
<ol>${(a.tahapan || []).map((t) => `<li>${e(t)}</li>`).join('')}</ol>
<h3>2. Tujuan Pemrosesan Data Pribadi</h3>
<div>${mlPdf(a.tujuan)}</div>
<h3>3. Data Pribadi siapa yang diproses dalam aktivitas ini dan jenis Data Pribadi yang diproses</h3>
<table class="kv">
    ${tr('Kategori Subjek Data Pribadi', e((p.kategori_subjek || []).join(', ')))}
    ${tr('Estimasi jumlah Subjek Data Pribadi', nf(p.estimasi_subjek) + ' orang')}
    ${tr('Pemrosesan melibatkan Data Pribadi Anak', `${kotak(ya(p.data_anak))} Ya &nbsp;&nbsp; ${kotak(!ya(p.data_anak))} Tidak${ya(p.data_anak) && filled(p.data_anak_keterangan) ? '<br>' + mlPdf(p.data_anak_keterangan) : ''}`)}
    ${tr('Pemrosesan melibatkan kelompok rentan (disabilitas, lansia dan lainnya)', `${kotak(ya(p.kelompok_rentan))} Ya &nbsp;&nbsp; ${kotak(!ya(p.kelompok_rentan))} Tidak${ya(p.kelompok_rentan) && filled(p.kelompok_rentan_keterangan) ? '<br>' + mlPdf(p.kelompok_rentan_keterangan) : ''}`)}
</table>
<div style="margin-top:6pt"><strong>a. Data Pribadi yang bersifat spesifik:</strong></div>
${filled(p.jenis_spesifik) ? `<ul>${p.jenis_spesifik.map((k) => `<li>${e(R.labelJenis(k, p))}</li>`).join('')}</ul>` : '<div class="muted">Tidak ada.</div>'}
<div style="margin-top:6pt"><strong>b. Data Pribadi yang bersifat umum:</strong></div>
${filled(p.jenis_umum) ? `<ul>${p.jenis_umum.map((k) => `<li>${e(R.labelJenis(k, p))}</li>`).join('')}</ul>` : '<div class="muted">Tidak ada.</div>'}
<h3>4. Pihak yang Terlibat dalam Pemrosesan</h3>
<table class="grid kecil">
    <tr><th>Pihak</th><th>Peran/Kategori Pihak</th><th>Dalam Negeri/Luar Negeri</th><th>Data yang Diakses</th><th>Dasar Keterlibatan</th><th>Keterangan</th></tr>
    ${(ds.pihak || []).map((ph) => `<tr><td>${e(ph.nama)}</td><td>${e(L.peran[ph.peran] ?? ph.peran)}</td><td>${e(L.lokasi[ph.lokasi] ?? ph.lokasi)}</td><td>${e(Object.values(ph.data || []).map((k) => jenisLbl[k] ?? k).join(', '))}</td><td>${mlPdf(ph.dasar)}</td><td>${filled(ph.keterangan) ? mlPdf(ph.keterangan) : '-'}</td></tr>`).join('')}
</table>

<h2 class="halaman-baru">D. PENILAIAN KEBUTUHAN DAN PROPORSIONALITAS</h2>
${Object.values(L.penilaian).map((grup) => `<h3>${e(grup.judul)}</h3>
<table class="grid">
    <tr><th>Pertanyaan</th><th class="c" style="width:12%">Ya/Tidak</th><th style="width:40%">Keterangan</th></tr>
    ${Object.entries(grup.items).map(([key, tanya]) => `<tr><td>${e(tanya)}</td><td class="c">${e(L.jawaban[kb.jawaban?.[key]] ?? '-')}</td><td>${mlPdf(kb.alasan?.[key] ?? '-')}</td></tr>`).join('')}
</table>`).join('')}

<h2 class="halaman-baru">E. PENILAIAN RISIKO</h2>
<h3>1. Metodologi Penilaian Risiko dengan Matriks Risiko</h3>
<table class="matriks">
    <tr><th colspan="3" rowspan="3">Matriks Risiko 5X5</th><th colspan="5">Level Dampak</th></tr>
    <tr>${[1, 2, 3, 4, 5].map((x) => `<th>${x}</th>`).join('')}</tr>
    <tr>${[1, 2, 3, 4, 5].map((x) => `<th>${e(m.dampak[x].nama)}</th>`).join('')}</tr>
    ${[1, 2, 3, 4, 5].map((k) => `<tr>${k === 1 ? '<th rowspan="5" style="width:40pt">Level Kemungkinan</th>' : ''}<th style="width:14pt">${k}</th><th>${e(m.kemungkinan[k].nama)}</th>${[1, 2, 3, 4, 5].map((x) => `<td style="${warnaSel(MR.level(k * x, m))}">${k * x}</td>`).join('')}</tr>`).join('')}
</table>
<h3>2. Kategori Tingkat Risiko</h3>
<table class="grid" style="width:75%">
    <tr><th colspan="2">Level Risiko</th><th class="c">Rentang Besaran Risiko</th><th style="width:22%">Keterangan Warna</th></tr>
    ${Object.entries(MR.KAT).map(([i, kt]) => `<tr><td class="c" style="width:8%">${i}</td><td>${e(kt.nama)}</td><td class="c">${bawah(+i)}–${atas(+i)}</td><td style="background:${kt.warna}"></td></tr>`).join('')}
</table>
<h3>3. Skala Kemungkinan Terjadi (<em>Likelihood</em>)</h3>
<table class="grid">
    <tr><th class="c" style="width:10%">Skor</th><th style="width:30%">Level Kemungkinan</th><th>Periode Kejadian</th></tr>
    ${[1, 2, 3, 4, 5].map((k) => `<tr><td class="c" style="${warnaSel(k)}">${k}</td><td style="${warnaSel(k)}">${e(m.kemungkinan[k].nama)}</td><td>${uPdf(m.kemungkinan[k].periode)}</td></tr>`).join('')}
</table>
<h3 class="halaman-baru">4. Skala Dampak Kejadian (<em>Impact</em>)</h3>
<table class="grid kecil">
    <tr><th rowspan="2" style="width:13%">Level Dampak</th><th rowspan="2" class="c" style="width:6%">Skor</th><th>Dampak Finansial</th><th colspan="3" class="c">Dampak Non-Finansial</th></tr>
    <tr><th style="width:12%">Rupiah</th><th>Reputasi</th><th>Kepatuhan Regulasi</th><th>Hukum</th></tr>
    ${[1, 2, 3, 4, 5].map((x) => `<tr><td style="${warnaSel(x)}">${e(m.dampak[x].nama)}</td><td class="c">${x}</td><td>${uPdf(m.dampak[x].finansial)}</td><td>${uPdf(m.dampak[x].reputasi)}</td><td>${uPdf(m.dampak[x].kepatuhan)}</td><td>${uPdf(m.dampak[x].hukum)}</td></tr>`).join('')}
</table>
<h3 class="halaman-baru">5. Identifikasi dan Analisis Risiko Inheren</h3>
<table class="grid kecil">
    <tr><th class="c" style="width:5%">No.</th><th style="width:20%">Siklus Pemrosesan Data</th><th>Risiko</th><th class="c" style="width:11%">Kemungkinan</th><th class="c" style="width:9%">Dampak</th><th class="c" style="width:11%">Skor Risiko Inheren</th></tr>
    ${Object.entries(MR.SIKLUS).map(([s, label], n) => {
        const no = n + 1;
        const rows = Object.values(inheren[s] || []);
        if (!rows.length) return `<tr><td class="c">${no}</td><td>${e(label)}</td><td colspan="4" class="muted">Tidak ada risiko teridentifikasi.</td></tr>`;
        return rows.map((r, j) => { const skor = (parseInt(r.kemungkinan, 10) || 0) * (parseInt(r.dampak, 10) || 0); return `<tr>${j === 0 ? `<td class="c" rowspan="${rows.length}">${no}</td><td rowspan="${rows.length}">${e(label)}</td>` : ''}<td><strong>R${no}.${j + 1}</strong> ${e(r.risiko)}</td><td class="c">${e(r.kemungkinan)}</td><td class="c">${e(r.dampak)}</td><td class="c" style="${warnaSel(MR.level(skor, m))}"><strong>${skor}</strong></td></tr>`; }).join('');
    }).join('')}
</table>

<h2 class="halaman-baru">F. LANGKAH PENGENDALIAN DAN PENANGANAN RISIKO</h2>
<h3>1. Langkah Pengendalian</h3>
${!kontrolRows.length ? '<div class="muted">Belum ada langkah pengendalian yang tercatat.</div>' : `<table class="grid kecil">
    <tr><th class="c" style="width:5%">No.</th><th class="c" style="width:8%">No. Risiko</th><th>Kontrol Saat Ini</th><th style="width:10%">Status</th><th style="width:22%">Bukti Dukung</th><th style="width:16%">Keterangan (Organisasi/ Operasional/ Teknis)</th></tr>
    ${kontrolRows.map((k, n) => `<tr><td class="c">${n + 1}</td><td class="c">${e(k.kode)}</td><td>${mlPdf(k.langkah)}</td><td>${e(L.status_kontrol[k.status] ?? k.status)}</td><td>${filled(k.bukti) ? e(k.bukti) : '-'}</td><td>${e(L.jenis_kontrol[k.jenis] ?? k.jenis)}</td></tr>`).join('')}
</table>`}
<h3>2. Identifikasi Risiko Residual dan Keputusan Penanganan</h3>
<table class="grid kecil">
    <tr><th class="c" style="width:7%">No.</th><th>Risiko (Residual)</th><th class="c" style="width:8%">Skor Risiko Inheren</th><th>Langkah Mitigasi</th><th class="c" style="width:9%">Kemungkinan (Residual)</th><th class="c" style="width:8%">Dampak (Residual)</th><th class="c" style="width:8%">Skor Risiko Residual</th><th style="width:10%">Keputusan</th></tr>
    ${residualRows.map((r) => `<tr><td class="c">${e(r.kode)}</td><td>${mlPdf(r.risiko)}</td><td class="c" style="${warnaSel(r.inh_lv)}">${r.inh}</td><td>${mlPdf(r.langkah)}</td><td class="c">${e(r.kemungkinan)}</td><td class="c">${e(r.dampak)}</td><td class="c" style="${warnaSel(r.lv)}"><strong>${r.skor}</strong></td><td>${e(L.keputusan[r.keputusan] ?? r.keputusan)}</td></tr>`).join('')}
</table>
<h3>3. Langkah Penanganan Risiko</h3>
${!penangananRows.length ? '<div class="muted">Tidak ada risiko dengan keputusan Mitigasi.</div>' : `<table class="grid kecil">
    <tr><th class="c" style="width:8%">No. Risiko</th><th>Langkah Mitigasi yang Direncanakan</th><th style="width:20%">Penanggung Jawab</th><th style="width:15%">Target Waktu Penyelesaian</th><th style="width:13%">Status</th></tr>
    ${penangananRows.map((pp) => `<tr><td class="c">${e(pp.kode)}</td><td>${mlPdf(pp.langkah)}</td><td>${e(pp.pj)}</td><td>${bulanTh(pp.bulan, pp.tahun)}</td><td>${e(L.status_penanganan[pp.status] ?? pp.status)}</td></tr>`).join('')}
</table>`}

<h2 class="halaman-baru">G. REKOMENDASI DENGAN PPDP DAN LEMBAGA</h2>
<table class="kv">
    ${tr('Tanggal rekomendasi PPDP', tglYmd(rk.ppdp_tanggal))}
    ${tr('Saran/rekomendasi PPDP', isiPdf(rk.ppdp_saran))}
    ${tr('Tindak lanjut atas saran PPDP', isiPdf(rk.ppdp_tindak_lanjut))}
    ${tr(`Jika salah satu kondisi berikut terpenuhi, dipertimbangkan untuk konsultasi dengan
                Lembaga sebelum pemrosesan data pribadi dilanjutkan`, `<ul>
                    <li>Pemrosesan berpotensi menimbulkan kerugian materiil dan/atau imateriil signifikan pada Subjek
                        Data Pribadi yang belum sepenuhnya dapat dimitigasi</li>
                    <li>Tidak tersedia langkah mitigasi yang memadai terhadap risiko yang teridentifikasi</li>
                </ul>`)}
    ${tr('Konsultasi dengan Lembaga', `${kotak(rk.lembaga_konsultasi === 'ya')} Dilakukan &nbsp;&nbsp; ${kotak(rk.lembaga_konsultasi === 'tidak')} Tidak dilakukan`)}
    ${rk.lembaga_konsultasi === 'ya' ? tr('Tanggal rekomendasi Lembaga', tglYmd(rk.lembaga_tanggal)) + tr('Saran/rekomendasi Lembaga', isiPdf(rk.lembaga_saran)) + tr('Tindak lanjut atas saran Lembaga', isiPdf(rk.lembaga_tindak_lanjut)) : ''}
</table>

<h2 class="halaman-baru">H. KESIMPULAN DAN KEPUTUSAN</h2>
<h3>1. Ringkasan Penilaian</h3>
<table class="grid">
    <tr><th style="width:34%">Aspek</th><th>Kesimpulan</th></tr>
    <tr><td>Kebutuhan dan Proporsionalitas</td><td>${isiPdf(ks.ringkasan?.kebutuhan)}</td></tr>
    <tr><td>Risiko Inheren (Sebelum Mitigasi) Tertinggi</td><td>${isiPdf(ks.ringkasan?.inheren)}</td></tr>
    <tr><td>Risiko Residual (Setelah Mitigasi) Tertinggi</td><td>${isiPdf(ks.ringkasan?.residual)}</td></tr>
    <tr><td>Efektivitas Langkah Mitigasi</td><td>${Object.entries(L.efektivitas).map(([k, l]) => `${kotak(ks.efektivitas === k)} ${e(l)}&nbsp;&nbsp;&nbsp;`).join('')}</td></tr>
</table>
<h3>2. Keputusan Akhir Pemrosesan</h3>
<div class="pilihan">${Object.entries(L.keputusan_akhir).map(([k, l]) => `<div>${kotak(ks.keputusan_akhir === k)} ${e(bagian(l))}</div>`).join('')}</div>
<div style="margin-top:8pt"><strong>Catatan tambahan:</strong></div>
<div class="catatan">${filled(ks.catatan) ? mlPdf(ks.catatan) : '&nbsp;'}</div>
<h3 class="halaman-baru">3. Ringkasan Publik</h3>
<div class="catatan">${filled(ks.ringkasan_publik) ? mlPdf(ks.ringkasan_publik) : '-'}</div>

<div class="blok-ttd">
    <div class="tempat">
        Tanggal Pengesahan<br>
        ${e(pengesahan.lokasi)}, ${e(pengesahan.tanggal)}
    </div>
    <table class="ttd">
        <tr>
            <td style="width:50%">${kolomTtd('koordinator', pengesahan.label, 'Disusun & Diinventarisasi oleh,', 'Koordinator PPDP', o.nama_instansi ?? '', o.koordinator_nama ?? null)}</td>
            <td style="width:50%">${kolomTtd('ppdp', pengesahan.label, 'Diverifikasi & Direkomendasikan oleh,', 'Pejabat Pelindung Data Pribadi (PPDP)', R.namaPemda(o), o.nama_ppdp ?? null)}</td>
        </tr>
        <tr>
            <td colspan="2" style="width:100%; padding-top:20pt">${kolomTtd('pengendali', pengesahan.label, 'Disetujui dan Disahkan oleh,', o.jabatan_pengendali ?? '', 'selaku Pengendali Data Pribadi Perangkat Daerah', o.nama_pengendali ?? null)}</td>
        </tr>
    </table>
</div>`;
        return html;
    }

    async function cetakDpia(form) {
        const galat = form.querySelector('[data-galat-pdf]');
        const tunjuk = (t) => { galat.textContent = t; galat.hidden = !t; };
        tunjuk('');
        const ropa = state.ropa, dpia = dpiaState();
        const m = masalahDpia(ropa, dpia);
        if (m.length) return tunjuk('DPIA belum lengkap: ' + m[0]);
        const cakupan = form.querySelector('input[name=cakupan]:checked')?.value;
        const lokasi = form.lokasi.value.trim();
        const tanggal = form.tanggal.value;
        if (!['ropa', 'dpia', 'keduanya'].includes(cakupan) || !lokasi || lokasi.length > 100 || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
            return tunjuk('Pilih dokumen yang dicetak, lalu isi lokasi dan tanggal pengesahan dengan benar sebelum mencetak PDF.');
        }
        const label = {};
        try {
            for (const k of [...form.querySelectorAll('[data-tte-cek]:checked')].map((c) => c.value)) {
                label[k] = await bacaLabel(form.querySelector(`input[name="tte_label[${k}]"]`)?.files?.[0]);
            }
        } catch (pg) { return tunjuk(String(pg)); }

        const kode = kodeDpia(ropa);
        const nama = { ropa: ropa.nomor, dpia: kode, keduanya: `${ropa.nomor}_${kode}` }[cakupan];
        const css = document.getElementById('pdf-css-dpia').innerHTML + document.getElementById('pdf-css-ropa').innerHTML;
        const isi = isiDpiaPdf(ropa, dpia, cakupan, { lokasi, tanggal: tglYmd(tanggal), label });
        cetak(nama, dokumenCetak(cakupan === 'ropa' ? ropa.nomor : kode, isi, css, ''));
        form.closest('dialog')?.close();
    }

    /** Kebijakan Privasi (KebijakanPrivasiController + kebijakan/pdf.blade.php) */
    function isiKebijakanPdf(ropa) {
        const o = ropa.organisasi, a = ropa.aktivitas, p = ropa.pemetaan, h = ropa.hak, s = ropa.siklus;
        const L = S.labels;
        let no = 0;
        const bab = (judul) => `<h2>${++no}. ${e(judul)}</h2>`;
        const dasar = a.dasar || [];
        const persetujuan = dasar.includes('consent');
        const umum = p.jenis_umum || [], spesifik = p.jenis_spesifik || [];
        const pn = R.penerima(p);
        const transfer = [...pn.transfer.map((t) => ({ ...t, lokasi: S.negara[t.negara] ?? t.negara ?? '-' })), ...pn.pengungkapan.map((t) => ({ ...t, lokasi: '-' }))];
        const anak = ya(p.data_anak), rentan = ya(p.kelompok_rentan);
        const kontak = Object.entries({ Telepon: o.telepon, Surel: o.email }).filter(([, v]) => filled(v));
        const layanan = a.nama_aktivitas, instansi = o.nama_instansi;
        const ml = (t) => nl2br(t);
        return `<div class="judul">
    <div class="draft">DRAFT</div>
    <h1>KEBIJAKAN PRIVASI</h1>
    <div class="layanan">${e(layanan)}</div>
    <div class="instansi">${e(instansi)}</div>
</div>
${bab('Tentang Kebijakan Ini')}
<p>${e(instansi)} ("kami") menyelenggarakan <strong>${e(layanan)}</strong> ("Layanan"). Kebijakan ini menjelaskan
    data pribadi apa yang kami proses dalam Layanan, untuk apa, siapa yang dapat mengaksesnya, berapa lama disimpan,
    bagaimana kami melindunginya, dan hak Anda atas data tersebut.</p>
<p>Kebijakan ini hanya berlaku untuk Layanan tersebut. Kebijakan ini tidak mengatur layanan lain, maupun pemanfaatan
    data oleh pihak penerima yang menjadi tanggung jawab pihak penerima tersebut.</p>
<p><strong>Pengendali Data Pribadi</strong> untuk Layanan ini adalah ${e(instansi)}, ${e(o.alamat)}.
    Kami telah menunjuk Pejabat Pelindung Data Pribadi yang dapat dihubungi melalui kanal pada bagian Hubungi Kami.
    Kebijakan ini disusun berdasarkan Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP).</p>

${bab('Data Pribadi yang Kami Proses')}
<p>Layanan memproses data pribadi <strong>${e((p.kategori_subjek || []).join(', '))}</strong>${anak || rentan ? ', termasuk' : ''}
    ${anak ? 'anak' : ''}${anak && rentan ? ' serta' : ''}${rentan ? ' kelompok rentan seperti penyandang disabilitas dan lansia' : ''}.</p>
<table>
    <tr><th style="width:62%">Jenis data</th><th>Kategori menurut UU PDP</th></tr>
    ${umum.map((k) => `<tr><td>${e(R.labelJenis(k, p))}</td><td>Umum (Pasal 4 ayat 3)</td></tr>`).join('')}
    ${spesifik.map((k) => `<tr><td>${e(R.labelJenis(k, p))}</td><td>Spesifik (Pasal 4 ayat 2)</td></tr>`).join('')}
</table>
<p><strong>Sumber data.</strong> Data diperoleh dari:</p>
<ul>${(p.pengumpulan || []).map((row) => `<li>${e(row.sumber)}</li>`).join('')}</ul>

${bab('Tujuan dan Dasar Hukum Pemrosesan')}
<p><strong>Tujuan.</strong> ${ml(a.tujuan)}</p>
<p>Data tidak digunakan untuk tujuan lain di luar tujuan tersebut.</p>
<p><strong>Dasar hukum</strong> (Pasal 20 ayat 2 UU PDP):</p>
<ul>${dasar.map((dd) => `<li>${e(L.dasar[dd] ?? dd)} (${e(K.pasal_dasar[dd] ?? '')})</li>`).join('')}</ul>
${persetujuan ? `<p>Untuk pemrosesan yang didasarkan pada persetujuan, Anda dapat menarik kembali persetujuan Anda sewaktu-waktu
    melalui kanal pada bagian Hubungi Kami. Penarikan persetujuan tidak memengaruhi keabsahan pemrosesan yang telah
    dilakukan sebelumnya.</p>` : ''}
${filled(a.referensi_hukum) ? `<p><strong>Peraturan yang menjadi rujukan:</strong></p><ol>${a.referensi_hukum.map((r) => `<li>${e(r)}</li>`).join('')}</ol>` : ''}

${bab('Bagaimana Data Diproses')}
<p>Pemrosesan data dalam Layanan berlangsung melalui tahapan berikut:</p>
<ol>${(a.tahapan || []).map((t) => `<li>${e(t)}</li>`).join('')}</ol>

${bab('Siapa yang Dapat Mengakses Data')}
${transfer.length ? `<p>Data hanya dapat diakses oleh pihak berikut, sebatas yang diperlukan untuk tujuannya:</p>
<table>
    <tr><th style="width:26%">Penerima</th><th style="width:14%">Negara (bila di luar Indonesia)</th><th style="width:32%">Tujuan</th><th>Data yang diterima</th></tr>
    ${transfer.map((t) => `<tr><td>${e(t.organisasi)}</td><td>${e(t.lokasi)}</td><td>${ml(t.tujuan)}</td><td>${e(Object.values(t.data || []).map((k) => L.jenis[k] ?? k).join(', '))}</td></tr>`).join('')}
</table>` : `<p>Data tidak dibagikan kepada pihak lain di luar ${e(instansi)}.</p>`}
<ul>
    <li>Kami <strong>tidak menjual, menyewakan, atau memperdagangkan</strong> data pribadi Anda.</li>
    <li>Data hanya dapat diungkapkan kepada aparat penegak hukum atau lembaga berwenang jika diwajibkan peraturan
        perundang-undangan, dan hanya sebatas yang diwajibkan.</li>
</ul>

${bab('Penyimpanan, Retensi, dan Pemusnahan')}
<p><strong>Masa penyimpanan:</strong> ${ml(s.masa_retensi)}</p>
<p><strong>Pemusnahan:</strong> ${ml(s.metode_pemusnahan)}</p>
<p><strong>Lokasi penyimpanan:</strong></p>
<ul>${(p.pengumpulan || []).map((row) => `<li>${e(row.lokasi)}</li>`).join('')}</ul>

${bab('Keamanan Data')}
<p>Kami menerapkan pengamanan teknis dan organisasi untuk melindungi data dari akses, pengungkapan, perubahan, dan
    penghapusan yang tidak sah. Pengamanan tersebut meliputi pembatasan akses berdasarkan peran dan kebutuhan tugas,
    enkripsi, pengamanan perangkat dan jaringan, pencatatan jejak audit, perjanjian kerahasiaan bagi petugas, serta
    pemantauan dan penanganan insiden keamanan.</p>
${R.wajibDpia(ropa) ? `<p>Karena pemrosesan ini tergolong berisiko tinggi menurut Pasal 34 UU PDP, kami telah melakukan Penilaian Dampak
    Pelindungan Data Pribadi sebelum Layanan dijalankan, dan meninjaunya secara berkala.</p>` : ''}
<p>Rincian teknis pengamanan tidak kami publikasikan untuk menjaga keamanan Layanan. Tidak ada sistem yang sepenuhnya
    bebas risiko, sehingga pengamanan kami tinjau dan perbarui secara berkala.</p>

${bab('Hak Anda')}
<p>Sebagai Subjek Data Pribadi, Anda memiliki hak berikut:</p>
<ol>${(h.hak || []).map((k) => `<li>${e(L.hak[k] ?? k)}</li>`).join('')}</ol>
<p><strong>Cara mengajukan permintaan.</strong> ${ml(h.mekanisme_hak)}</p>
<ul>
    <li>Kami dapat meminta verifikasi identitas sebelum menindaklanjuti permintaan, agar data Anda tidak diberikan kepada orang lain.</li>
    <li>Permintaan ditanggapi dalam jangka waktu yang ditetapkan UU PDP.</li>
    <li>Pengajuan permintaan tidak dipungut biaya.</li>
    <li>Sebagian hak dapat dibatasi dalam keadaan tertentu sebagaimana diatur dalam Pasal 15 UU PDP. Jika permintaan
        Anda ditolak atau dibatasi, kami sampaikan alasannya secara tertulis.</li>
</ul>

${anak || spesifik.length || rentan ? `${bab('Data Anak, Data Spesifik, dan Kelompok Rentan')}
<p>Layanan memproses
    ${e([anak ? 'data anak' : null, spesifik.length ? 'data pribadi yang bersifat spesifik' : null, rentan ? 'data kelompok rentan' : null].filter(Boolean).join(', '))}.
    Data tersebut hanya digunakan untuk tujuan yang dinyatakan dalam kebijakan ini, dengan akses yang lebih
    terbatas dan pengawasan yang lebih ketat.</p>
${anak && persetujuan ? `<p>Pemrosesan data anak yang didasarkan pada persetujuan dilakukan dengan persetujuan orang tua atau wali,
    sesuai Pasal 25 UU PDP.</p>` : ''}` : ''}

${bab('Jika Terjadi Kegagalan Pelindungan Data')}
<p>Jika terjadi kegagalan pelindungan data pribadi dalam Layanan, kami memberitahukannya secara tertulis paling
    lambat 3 x 24 jam kepada Subjek Data Pribadi yang terdampak dan kepada lembaga penyelenggara pelindungan data
    pribadi, sesuai Pasal 46 UU PDP. Pemberitahuan memuat data yang terungkap, kapan dan bagaimana data terungkap,
    serta upaya penanganan dan pemulihan.</p>
<p>Jika Anda menemukan atau menduga adanya penyalahgunaan data dari Layanan ini, segera laporkan kepada kami.</p>

${bab('Hubungi Kami')}
<p>Pertanyaan, permintaan hak, dan pengaduan terkait Layanan dapat disampaikan kepada Pejabat Pelindung Data Pribadi ${e(instansi)}:</p>
<table>
    ${kontak.map(([j, v]) => `<tr><td style="width:26%"><strong>${e(j)}</strong></td><td>${e(v)}</td></tr>`).join('')}
    <tr><td style="width:26%"><strong>Alamat</strong></td><td>${e(instansi)}, ${e(o.alamat)}</td></tr>
</table>
<p>Jika Anda tidak puas dengan tanggapan kami, Anda dapat menyampaikan pengaduan kepada lembaga penyelenggara
    pelindungan data pribadi sesuai UU PDP.</p>

${bab('Perubahan Kebijakan')}
<p>Kami meninjau kebijakan ini secara berkala, dan setiap kali terjadi perubahan jenis data, penerima data, atau cara
    pemrosesan. Perubahan penting akan diumumkan bersama tanggal pembaruannya.</p>
<p><strong>Terakhir diperbarui:</strong> ${tglYmd(hariIni())}</p>`;
    }

    function cetakKebijakan() {
        const ropa = state.ropa;
        if (!R.lengkap(ropa)) { galatAtas('Lengkapi seluruh tab RoPA terlebih dahulu untuk membuat draf Kebijakan Privasi.'); return; }
        const css = document.getElementById('pdf-css-kebijakan').innerHTML;
        cetak('Kebijakan-Privasi-' + ropa.nomor, dokumenCetak('Kebijakan Privasi — ' + ropa.aktivitas.nama_aktivitas, isiKebijakanPdf(ropa), css, '',
            { label: 'DRAFT', margin: '1.8cm 1.8cm 4cm 1.8cm', lebarLabel: '1.9cm' }));
    }
