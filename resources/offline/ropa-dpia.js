/*
 * Mesin versi offline RoPA & DPIA.
 *
 * Form setiap tab berasal dari view Blade yang sama dengan aplikasi; aturan validasi, pesan, dan label
 * dikirim dari server dalam <script id="spek">. File ini meniru alur server:
 *   isi form  → kumpulkan (seperti PHP membaca POST) → normalisasi (trim, "" → null)
 *   → bersihkan (RopaController::dataTab) → validasi (aturan Laravel) → simpan.
 * Bagian yang menyalin logika PHP diberi keterangan sumbernya agar mudah disamakan bila server berubah.
 */
(function () {
    'use strict';

    const S = JSON.parse(document.getElementById('spek').textContent);
    const V = S.validasi;
    const K = S.konstanta;
    const TABS = Object.keys(S.tabs);
    const KUNCI = 'ropa-dpia-offline:v1';
    const KUNCI_SETUJU = 'ropa-dpia-offline:persetujuan';
    const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

    // =====================================================================
    //  Penyimpanan (browser) & utilitas
    // =====================================================================
    let state = baca();
    let tabAktif = null;

    function baca() {
        try {
            const s = JSON.parse(localStorage.getItem(KUNCI) || 'null');
            if (s && typeof s === 'object' && s.ropa && typeof s.ropa === 'object') return s;
        } catch (e) { /* abaikan */ }
        return { ropa: {}, dpia: [] };
    }
    function tulis() {
        try { localStorage.setItem(KUNCI, JSON.stringify(state)); }
        catch (e) { pesan('err', 'Isian tidak dapat disimpan di browser ini (penyimpanan penuh atau diblokir). Segera Ekspor data (JSON).'); }
    }

    const klon = (x) => JSON.parse(JSON.stringify(x));
    const isArr = Array.isArray;
    const isObj = (x) => x !== null && typeof x === 'object' && !isArr(x);
    const filled = (v) => !(v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || (isArr(v) && v.length === 0) || (isObj(v) && Object.keys(v).length === 0));
    const e = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
    const nl2br = (t) => e(t).replace(/(\r\n|\n\r|\r|\n)/g, '<br />$1');
    const ambil = (obj, path) => path.split('.').reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), obj);
    const punya = (obj, path) => {
        let o = obj;
        for (const k of path.split('.')) {
            if (o === null || typeof o !== 'object' || !(k in o)) return false;
            o = o[k];
        }
        return true;
    };

    // Waktu WITA (Asia/Makassar, UTC+8, tanpa musim panas)
    const wita = (d = new Date()) => new Date(d.getTime() + 8 * 3600e3);
    const p2 = (n) => String(n).padStart(2, '0');
    function hariIni() { const w = wita(); return `${w.getUTCFullYear()}-${p2(w.getUTCMonth() + 1)}-${p2(w.getUTCDate())}`; }
    function sekarangIso() {
        const w = wita();
        return `${w.getUTCFullYear()}-${p2(w.getUTCMonth() + 1)}-${p2(w.getUTCDate())}T${p2(w.getUTCHours())}:${p2(w.getUTCMinutes())}:${p2(w.getUTCSeconds())}+08:00`;
    }
    function tglYmd(ymd) {   // 'd F Y'
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
        return m ? `${m[3]} ${BULAN[+m[2] - 1]} ${m[1]}` : '-';
    }
    function tglIso(iso) {   // 'd F Y, H:i' WITA
        const t = Date.parse(iso);
        if (isNaN(t)) return '-';
        const w = wita(new Date(t));
        return `${p2(w.getUTCDate())} ${BULAN[w.getUTCMonth()]} ${w.getUTCFullYear()}, ${p2(w.getUTCHours())}:${p2(w.getUTCMinutes())} WITA`;
    }
    const angkaId = (n) => String(parseInt(n, 10) || 0).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

    /** RopaController::nomorBaru() */
    function nomorBaru() {
        const abjad = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const acak = new Uint32Array(6);
        crypto.getRandomValues(acak);
        let s = '';
        for (const x of acak) s += abjad[x % abjad.length];   // 2^32 habis dibagi 32: tanpa bias
        return 'ROPA-' + hariIni().replaceAll('-', '') + '-' + s;
    }

    // =====================================================================
    //  Logika status (App\Support\RopaStatus, RopaController static)
    // =====================================================================
    const R = {
        lengkap: (ropa) => TABS.every((t) => ropa[t] !== undefined),
        koordinatorLengkap: (ropa) => filled(ropa.organisasi?.koordinator_nama) && filled(ropa.organisasi?.koordinator_jabatan),
        hakTidakDifasilitasi(ropa) {
            if (ropa.hak === undefined) return [];
            const ada = (ropa.hak.hak || []).map(String);
            return Object.keys(S.labels.hak).filter((k) => !ada.includes(k));
        },
        indikatorAktif(ropa) {
            const ind = (ropa.risiko?.indikator || []).filter((k) => k !== K.indikator_otomatis && k !== K.indikator_hak);
            if (filled(ropa.pemetaan?.jenis_spesifik)) ind.push(K.indikator_otomatis);
            if (R.hakTidakDifasilitasi(ropa).length) ind.push(K.indikator_hak);
            return Object.keys(S.labels.risiko).filter((k) => ind.includes(k));
        },
        wajibDpia: (ropa) => R.indikatorAktif(ropa).length > 0,
        versiTerakhir(ropa) {
            let akhir = null;
            for (const rw of ropa.dokumen?.riwayat || []) {
                if (!isObj(rw) || !filled(rw.versi)) continue;
                if (akhir === null || String(rw.tanggal ?? '') >= String(akhir.tanggal ?? '')) akhir = rw;
            }
            return akhir ? akhir.versi : null;
        },
        namaPemda: (o) => (filled(o?.nama_pemda) ? String(o.nama_pemda).trim() : 'Nama Pemda'),
        /** RopaController::keteranganJenis() / labelJenis() */
        keteranganJenis(p, jenis) {
            const f = K.keterangan_jenis[jenis];
            return f && filled(p?.[f]) ? String(p[f]).trim() : null;
        },
        labelJenis(jenis, p) {
            const label = S.labels.jenis[jenis] ?? jenis;
            const ket = R.keteranganJenis(p, jenis);
            return ket === null ? label : label + ': ' + ket;
        },
        penerima(p) {
            const transfer = [];
            const pengungkapan = [...(isArr(p.pengungkapan) ? p.pengungkapan : Object.values(p.pengungkapan || {}))];
            for (const row of isArr(p.transfer) ? p.transfer : Object.values(p.transfer || {})) {
                if (!isObj(row)) continue;
                if ('negara' in row) transfer.push(row);
                else { const r = { ...row }; delete r.peran; pengungkapan.push(r); }
            }
            return { transfer, pengungkapan };
        },
        kelompokkan(daftar) {
            const kunci = {
                organisasi: ['sop', 'kebijakan', 'surat edaran', 'keputusan', 'sk ', 'pernyataan', 'nda',
                    'perjanjian', 'kerahasiaan', 'pedoman', 'prosedur', 'penunjukan', 'regulasi'],
                operasional: ['bimtek', 'pelatihan', 'sosialisasi', 'backup', 'cadangan', 'filing', 'filling',
                    'lemari', 'kunci', 'arsip', 'jadwal', 'penghancur', 'pemusnahan', 'peninjauan'],
            };
            const hasil = { organisasi: [], operasional: [], teknis: [] };
            for (const x of daftar || []) {
                if (typeof x !== 'string' || x.trim() === '') continue;
                const t = x.toLowerCase();
                let kel = 'teknis';
                luar: for (const [k, kata] of Object.entries(kunci)) {
                    for (const w of kata) if (t.includes(w)) { kel = k; break luar; }
                }
                hasil[kel].push(x.trim());
            }
            return hasil;
        },
        pengamanan(s) {
            let ada = false;
            const hasil = {};
            for (const k of Object.keys(K.kelompok_pengamanan)) {
                ada = ada || (`pengamanan_${k}` in s);
                hasil[k] = Object.values(s[`pengamanan_${k}`] || []);
            }
            return ada ? hasil : R.kelompokkan(s.pengamanan || []);
        },
        /** RopaController::dokumenDefault() */
        dokumenDefault(ropaJson) {
            const m = /^ROPA-(\d{4})(\d{2})(\d{2})-/.exec(String(ropaJson.nomor || ''));
            const tgl = m && !isNaN(Date.parse(`${m[1]}-${m[2]}-${m[3]}`)) ? `${m[1]}-${m[2]}-${m[3]}` : hariIni();
            const review = (parseInt(tgl.slice(0, 4), 10) + 1) + tgl.slice(4);
            const o = ropaJson.organisasi || {};
            const oleh = o.koordinator_nama ?? o.nama_ppdp ?? null;
            return {
                tanggal_penyusunan: tgl,
                tanggal_review: review.endsWith('-02-29') ? review.slice(0, 8) + '03-01' : review,
                status_dokumen: 'draf',
                riwayat: [{ versi: '1.0', tanggal: tgl, deskripsi: 'Penyusunan awal', oleh: filled(oleh) ? oleh : 'Penyusun' }],
            };
        },
    };

    // =====================================================================
    //  Membaca form seperti PHP membaca POST (nama[a][b][], indeks baris → posisi)
    // =====================================================================
    function segmen(nama) {
        const m = /^([^[]+)((?:\[[^\]]*\])*)$/.exec(nama);
        if (!m) return [nama];
        return [m[1], ...[...m[2].matchAll(/\[([^\]]*)\]/g)].map((x) => x[1])];
    }
    const segIndeks = (s) => /^\d+$/.test(s) || /^__\w+__$/.test(s);
    /** Segmen angka yang merupakan KUNCI, bukan nomor baris: metodologi DPIA (1–5) dan ID risiko setelah kontrol/residual. */
    const kunciLiteral = (jalur) => jalur[0] === 'metodologi' || (jalur.length === 1 && (jalur[0] === 'kontrol' || jalur[0] === 'residual'));

    /** Jalur data setiap elemen bernama. Indeks baris diubah menjadi posisi (urutan di halaman). */
    function petaElemen(form, ikutkan) {
        const posisi = new Map();   // prefix → Map(kunci mentah → posisi)
        const dorong = new Map();   // prefix → jumlah elemen "[]" (non-checkbox)
        const hasil = [];
        for (const el of form.elements) {
            if (!el.name || el.type === 'file' || el.type === 'button' || el.type === 'submit') continue;
            if (!ikutkan(el)) continue;
            const segs = segmen(el.name);
            const jalur = [];
            let anggota = false;
            for (let i = 0; i < segs.length; i++) {
                const s = segs[i];
                const pre = jalur.join('.');
                if (s === '') {
                    if (el.type === 'checkbox' || el.type === 'radio') { anggota = true; break; }
                    const n = dorong.get(pre) || 0;
                    dorong.set(pre, n + 1);
                    jalur.push(String(n));
                } else if (i > 0 && segIndeks(s) && !kunciLiteral(jalur)) {
                    if (!posisi.has(pre)) posisi.set(pre, new Map());
                    const m = posisi.get(pre);
                    if (!m.has(s)) m.set(s, m.size);
                    jalur.push(String(m.get(s)));
                } else {
                    jalur.push(s);
                }
            }
            hasil.push({ el, jalur: jalur.join('.'), anggota });
        }
        return hasil;
    }

    function setJalur(obj, jalur, nilai, dorongKe) {
        const ks = jalur.split('.');
        let o = obj;
        for (let i = 0; i < ks.length; i++) {
            const k = ks[i];
            const akhir = i === ks.length - 1 && !dorongKe;
            if (akhir) { o[k] = nilai; return; }
            const berikut = i + 1 < ks.length ? ks[i + 1] : null;
            if (o[k] === undefined || o[k] === null || typeof o[k] !== 'object') {
                o[k] = berikut !== null && /^\d+$/.test(berikut) ? [] : (berikut === null ? [] : {});
            }
            o = o[k];
        }
        if (dorongKe) o.push(nilai);
    }

    /** Isi form → data (seperti $request->all()) + peta jalur → elemen untuk menampilkan galat. */
    function kumpulkan(form) {
        const data = {};
        const peta = new Map();
        const daftar = petaElemen(form, (el) => !el.disabled && (!['checkbox', 'radio'].includes(el.type) || el.checked));
        for (const { el, jalur, anggota } of daftar) {
            // Saat form dikirim, browser mengubah setiap baris baru menjadi CRLF; disamakan agar data identik dengan server
            const nilai = el.value.replace(/\r\n|\r|\n/g, '\r\n');
            if (anggota) {
                const arr = ambil(data, jalur);
                const idx = isArr(arr) ? arr.length : 0;
                setJalur(data, jalur, nilai, true);
                if (!peta.has(`${jalur}.${idx}`)) peta.set(`${jalur}.${idx}`, el);
            } else {
                setJalur(data, jalur, nilai, false);
                if (!peta.has(jalur)) peta.set(jalur, el);
            }
        }
        return { data, peta };
    }

    /** Middleware web Laravel: TrimStrings + ConvertEmptyStringsToNull. */
    function normal(v) {
        if (isArr(v)) return v.map(normal);
        if (isObj(v)) { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = normal(x); return o; }
        if (typeof v === 'string') { const t = v.trim(); return t === '' ? null : t; }
        return v;
    }

    // =====================================================================
    //  Validator (meniru Illuminate\Validation\Validator untuk aturan yang dipakai)
    // =====================================================================
    const IMPLISIT = ['required', 'required_without', 'required_if', 'accepted'];
    const UKURAN = ['min', 'max', 'between', 'size'];

    function luaskan(pola, data, denganBintang = false) {   // 'a.*.b' → ['a.0.b', 'a.1.b'] sesuai data
        const ks = pola.split('.');
        const hasil = [];
        (function jalan(i, pre, nilai, bintang) {
            if (i === ks.length) { hasil.push(denganBintang ? { k: pre.join('.'), bintang } : pre.join('.')); return; }
            const k = ks[i];
            if (k === '*') {
                if (nilai === null || typeof nilai !== 'object') return;
                for (const kk of Object.keys(nilai)) jalan(i + 1, [...pre, kk], nilai[kk], [...bintang, kk]);
            } else {
                jalan(i + 1, [...pre, k], nilai === null || typeof nilai !== 'object' ? undefined : nilai[k], bintang);
            }
        })(0, [], data, []);
        return hasil;
    }

    /** Aturan yang merujuk isian lain: tanda * pada parameternya diganti indeks baris yang sedang divalidasi (Laravel). */
    const DEPENDEN = ['required_if', 'required_without', 'exclude_unless', 'gt', 'after', 'after_or_equal', 'before', 'before_or_equal'];

    const cocokPola = (pola, kunci) => new RegExp('^' + pola.split('*').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^.]*') + '$', 'u').test(kunci);

    function validasi(data, aturanPola, ctx) {
        const ext = { messages: V.messages, attributes: V.attributes, lang: V.lang, ...ctx };
        // Luaskan pola, simpan pola asal (untuk nama atribut)
        const aturan = [];
        for (const [pola, daftarPola] of Object.entries(aturanPola)) {
            const kunci = pola.includes('*') ? luaskan(pola, data, true) : [{ k: pola, bintang: [] }];
            for (const { k, bintang } of kunci) {
                const daftar = bintang.length
                    ? daftarPola.map(([n, prm]) => [n, DEPENDEN.includes(n) ? prm.map((x) => { let i = 0; return x.replace(/\*/g, () => bintang[i++] ?? '*'); }) : prm])
                    : daftarPola;
                aturan.push({ k, pola, daftar });
            }
        }
        const galat = {};
        const dikecualikan = new Set();

        const kosong = (v) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || (isArr(v) && v.length === 0) || (isObj(v) && Object.keys(v).length === 0);
        const tipe = (daftar) => daftar.some(([n]) => ['numeric', 'integer'].includes(n)) ? 'numeric' : (daftar.some(([n]) => n === 'array') ? 'array' : 'string');
        const ukuran = (v, t) => t === 'numeric' ? Number(v) : (t === 'array' ? (isObj(v) ? Object.keys(v).length : (v || []).length) : [...String(v ?? '')].length);
        const tanggal = (v) => { const t = Date.parse(v); return isNaN(t) ? null : t; };

        for (const { k, pola, daftar } of aturan) {
            const ada = punya(data, k);
            const nilai = ambil(data, k);
            const nullable = daftar.some(([n]) => n === 'nullable');

            const ex = daftar.find(([n]) => n === 'exclude_unless');
            if (ex) {
                const lain = ambil(data, ex[1][0]);
                if (!ex[1].slice(1).map(String).includes(String(lain ?? 'null'))) { dikecualikan.add(k); continue; }
            }

            for (const [nama, param] of daftar) {
                if (['nullable', 'exclude_unless'].includes(nama)) continue;
                const implisit = IMPLISIT.includes(nama);
                if (!implisit) {
                    if (typeof nilai === 'string' && nilai.trim() === '') continue;
                    if (!ada) continue;
                    if (nullable && nilai === null) continue;
                }

                let lolos = true;
                const t = tipe(daftar);
                switch (nama) {
                    case 'required': lolos = !kosong(nilai); break;
                    case 'required_without': lolos = !param.some((p) => kosong(ambil(data, p))) || !kosong(nilai); break;
                    case 'required_if': lolos = !param.slice(1).map(String).includes(String(ambil(data, param[0]) ?? '')) || !kosong(nilai); break;
                    case 'accepted': lolos = ['yes', 'on', '1', 1, true, 'true'].includes(nilai); break;
                    case 'string': lolos = typeof nilai === 'string'; break;
                    case 'array': lolos = isArr(nilai) || isObj(nilai); break;
                    case 'boolean': lolos = [true, false, 0, 1, '0', '1'].includes(nilai); break;
                    case 'integer': lolos = (typeof nilai === 'number' && Number.isInteger(nilai)) || (typeof nilai === 'string' && /^[+-]?(0|[1-9]\d*)$/.test(nilai)); break;
                    case 'numeric': lolos = (typeof nilai === 'number' && isFinite(nilai)) || (typeof nilai === 'string' && nilai.trim() !== '' && isFinite(Number(nilai))); break;
                    case 'min': lolos = ukuran(nilai, t) >= Number(param[0]); break;
                    case 'max': lolos = ukuran(nilai, t) <= Number(param[0]); break;
                    case 'between': { const u = ukuran(nilai, t); lolos = u >= Number(param[0]) && u <= Number(param[1]); break; }
                    case 'in': {
                        const pil = param.map((p) => (p === K.offline_dipilih ? null : p)).filter((p) => p !== null)
                            .concat(param.includes(K.offline_dipilih) ? (ext.dipilih || []) : []);
                        lolos = isArr(nilai) || isObj(nilai)
                            ? daftar.some(([n]) => n === 'array') && Object.values(nilai).every((x) => pil.includes(String(x)))
                            : pil.includes(String(nilai));
                        break;
                    }
                    case 'email': lolos = typeof nilai === 'string' && /^[^\s@"(),:;<>[\]\\]+@[^\s@"(),:;<>[\]\\]+$/.test(nilai); break;
                    case 'regex': {
                        const m = /^(.)(.*)\1([a-z]*)$/s.exec(param[0]);
                        lolos = typeof nilai === 'string' && !!m && new RegExp(m[2], m[3].replace(/[^imsu]/g, '')).test(nilai);
                        break;
                    }
                    case 'date_format': {
                        if (param[0] === 'Y-m-d') {
                            const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(nilai));
                            const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
                            lolos = !!m && d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
                        } else lolos = true;
                        break;
                    }
                    case 'after': case 'after_or_equal': case 'before': case 'before_or_equal': {
                        const lain = punya(data, param[0]) ? ambil(data, param[0]) : param[0];
                        const a = tanggal(nilai), b = tanggal(lain);
                        if (a === null || b === null) { lolos = false; break; }
                        lolos = { after: a > b, after_or_equal: a >= b, before: a < b, before_or_equal: a <= b }[nama];
                        break;
                    }
                    case 'distinct': lolos = true; break;
                    case 'gt': {
                        const lain = punya(data, param[0]) ? ambil(data, param[0]) : param[0];
                        lolos = t === 'numeric' ? Number(nilai) > Number(lain) : ukuran(nilai, t) > ukuran(lain, t);
                        break;
                    }
                }

                if (!lolos) {
                    galat[k] = pesanGalat(k, pola, nama, param, daftar, data, ext);
                    break;   // satu pesan per isian (seperti yang ditampilkan @error)
                }
            }
        }

        // Data tervalidasi (Validator::validated(), excludeUnvalidatedArrayKeys)
        const hasil = {};
        const semua = aturan.map((x) => x.k);
        for (const { k, daftar } of aturan) {
            if (dikecualikan.has(k)) continue;
            if (!punya(data, k)) continue;
            const v = ambil(data, k);
            if (daftar.some(([n]) => n === 'array') && v !== null && semua.some((x) => x.startsWith(k + '.'))) continue;
            setJalurLangsung(hasil, k, klon(v));
        }
        return { galat, data: phpArr(hasil) };
    }

    function setJalurLangsung(obj, jalur, nilai) {
        const ks = jalur.split('.');
        let o = obj;
        ks.forEach((k, i) => {
            if (i === ks.length - 1) { o[k] = nilai; return; }
            if (o[k] === undefined) o[k] = {};
            o = o[k];
        });
    }

    /** Bentuk larik seperti json_encode PHP: kunci 0..n-1 berurutan → array (termasuk kosong); selain itu objek. */
    function phpArr(x) {
        if (isArr(x)) return x.map(phpArr);
        if (!isObj(x)) return x;
        const ks = Object.keys(x);
        const o = {};
        for (const k of ks) o[k] = phpArr(x[k]);
        return ks.every((k, i) => k === String(i)) ? ks.map((k) => o[k]) : o;
    }

    /** FormatsMessages::getAttributeFromLocalArray(): kunci persis, lalu pola berbintang. */
    function cariAtribut(nm, sumber) {
        if (sumber[nm]) return sumber[nm];
        for (const [pola, isi] of Object.entries(sumber)) if (pola.includes('*') && cocokPola(pola, nm) && isi) return isi;
        return null;
    }

    function namaAtribut(k, pola, ext) {
        for (const nm of k === pola ? [k] : [k, pola]) {
            const a = cariAtribut(nm, ext.attributes);
            if (a) return a;
        }
        if (pola.includes('*')) return k;
        return k.replace(/_/g, ' ');
    }

    function pesanGalat(k, pola, nama, param, daftar, data, ext) {
        let msg = null;
        const kunciCari = [`${k}.${nama}`, nama, k];
        luar: for (const kk of kunciCari) {
            for (const [src, isi] of Object.entries(ext.messages)) {
                const cocok = src.includes('*') ? cocokPola(src, kk) : src === kk;
                if (cocok) { msg = typeof isi === 'object' ? isi[nama] ?? null : isi; if (msg !== null) break luar; }
            }
        }
        if (msg === null) {
            const l = ext.lang[nama];
            if (UKURAN.includes(nama) && isObj(l)) {
                const t = daftar.some(([n]) => ['numeric', 'integer'].includes(n)) ? 'numeric' : (daftar.some(([n]) => n === 'array') ? 'array' : 'string');
                msg = l[t];
            } else msg = typeof l === 'string' ? l : `validation.${nama}`;
        }
        const atr = namaAtribut(k, pola, ext);
        const tampil = (x) => namaAtribut(x, x, ext);
        const ganti = {
            attribute: atr,
            Attribute: atr.charAt(0).toUpperCase() + atr.slice(1),
            max: param[nama === 'between' ? 1 : 0], min: param[0], format: param[0],
            values: nama === 'in' ? param.join(', ') : param.map(tampil).join(' / '),
            other: tampil(param[0] || ''), value: param[1],
            date: punya(data, param[0] || '') ? tampil(param[0]) : param[0],
        };
        return msg.replace(/:([A-Za-z]+)/g, (m, x) => (ganti[x] !== undefined && ganti[x] !== null ? ganti[x] : m));
    }

    // =====================================================================
    //  RopaController::dataTab() — bersihkan, sinkronkan, validasi
    // =====================================================================
    function dataTab(tab, isiMentah, imporLama = false) {
        const d = normal(klon(isiMentah));
        const indeksAsal = {};

        if (tab === 'pemetaan' && 'transfer' in d) Object.assign(d, R.penerima({ transfer: d.transfer, pengungkapan: d.pengungkapan || [] }));

        // cleanLists()
        for (const f of V.list_fields) {
            if (!(f in d)) continue;
            const arr = isArr(d[f]) ? d[f] : (isObj(d[f]) ? Object.values(d[f]) : [d[f]]);
            indeksAsal[f] = [];
            d[f] = arr.filter((x, i) => { const ok = filled(x); if (ok) indeksAsal[f].push(i); return ok; });
        }
        for (const [f, kolom] of Object.entries(V.row_fields)) {
            if (!(f in d)) continue;
            const arr = isArr(d[f]) ? d[f] : (isObj(d[f]) ? Object.values(d[f]) : []);
            indeksAsal[f] = [];
            d[f] = arr.filter((row, i) => { const ok = isObj(row) && kolom.some((k) => filled(row[k])); if (ok) indeksAsal[f].push(i); return ok; });
        }

        if (tab === 'pemetaan') {   // syncDataAnak()
            const sp = (isArr(d.jenis_spesifik) ? d.jenis_spesifik : []).filter((x) => x !== 'anak');
            if (['1', 1, true, 'true', 'on', 'yes'].includes(d.data_anak)) sp.push('anak');
            d.jenis_spesifik = sp;
            // buangKeteranganJenis()
            const dipilih = [...(isArr(d.jenis_umum) ? d.jenis_umum : []), ...sp];
            for (const [jenis, f] of Object.entries(K.keterangan_jenis)) if (!dipilih.includes(jenis)) delete d[f];
        }
        if (tab === 'siklus' && 'pengamanan' in d && !Object.keys(K.kelompok_pengamanan).some((k) => `pengamanan_${k}` in d)) {
            const h = R.kelompokkan(isArr(d.pengamanan) ? d.pengamanan : []);
            for (const k of Object.keys(h)) d[`pengamanan_${k}`] = h[k];
        }
        if (tab === 'risiko') {
            d.indikator = (isArr(d.indikator) ? d.indikator : []).filter((x) => x !== K.indikator_otomatis && x !== K.indikator_hak);
        }

        let aturan = klon(V.rules[tab]);
        if (tab === 'organisasi' && imporLama && !filled(d.koordinator_nama)) {
            for (const f of K.field_koordinator) {
                aturan[f] = [['nullable', []], ...aturan[f].filter(([n]) => n !== 'nullable' && !n.startsWith('required'))];
            }
        }

        const dipilih = [...(isArr(d.jenis_umum) ? d.jenis_umum : []), ...(isArr(d.jenis_spesifik) ? d.jenis_spesifik : [])].map(String);
        const { galat, data } = validasi(d, aturan, { dipilih });
        if (Object.keys(galat).length) {
            const err = new Error('validasi');
            err.galat = galat;
            err.indeksAsal = indeksAsal;
            throw err;
        }
        return Object.assign(klon(V.defaults[tab] || {}), data);
    }

    // =====================================================================
    //  Tampilan: tab, isi form, galat
    // =====================================================================
    const formTab = (tab) => document.querySelector(`form[data-ropa-tab="${tab}"]`);

    function pesan(jenis, teks) {
        const el = document.querySelector('[data-pesan]');
        el.innerHTML = teks ? `<div class="alert ${jenis}">${e(teks)}</div>` : '';
    }
    function galatAtas(teks) {
        document.querySelector('[data-galat-atas]').innerHTML = teks ? `<div class="alert err">${e(teks)}</div>` : '';
    }

    function perbaruiKepala() {
        const ropa = state.ropa;
        document.querySelector('[data-nomor]').textContent = ropa.nomor || 'dibuat otomatis saat pertama kali menyimpan';
        document.querySelector('[data-diperbarui]').textContent = ropa.diperbarui ? tglIso(ropa.diperbarui) : '-';
        document.querySelectorAll('[data-ekspor]').forEach((a) => { a.hidden = !filled(ropa.nomor); });
        // ropa/form: bila semua tab tersimpan → Kebijakan Privasi + (Lanjut ke DPIA | Export PDF)
        const lengkap = R.lengkap(ropa), wajib = lengkap && R.wajibDpia(ropa);
        document.querySelectorAll('[data-aksi-lengkap]').forEach((x) => {
            x.hidden = !lengkap;
            x.querySelector('[data-ke-dpia]').hidden = !wajib;
            x.querySelector('[data-export-ropa]').hidden = wajib;
        });
    }

    function tampilkanModul(nama) {
        document.querySelectorAll('[data-modul]').forEach((s) => { s.hidden = s.dataset.modul !== nama; });
    }

    function tampilkanTab(tab, simpanPesan) {
        if (!TABS.includes(tab)) tab = TABS[0];
        tabAktif = tab;
        tampilkanModul('ropa');
        document.querySelectorAll('[data-tab]').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
        document.querySelectorAll('form[data-ropa-tab]').forEach((f) => { f.hidden = f.dataset.ropaTab !== tab; });
        if (!simpanPesan) pesan('', '');
        galatAtas('');
        isiForm(tab);
        perbaruiKepala();
        if (location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab);
    }

    /** Nilai awal tab yang belum pernah disimpan (sama dengan tampilan server untuk sesi kosong). */
    function nilaiAwal(tab) {
        if (tab === 'dokumen') {
            return { tanggal_penyusunan: hariIni(), status_dokumen: 'draf', riwayat: [{ versi: '1.0', tanggal: hariIni(), deskripsi: 'Penyusunan awal', oleh: '' }] };
        }
        return {};
    }

    function siapkanRepeater(rep, data) {
        const baris = rep.querySelector(':scope > [data-rows]');
        const tpl = rep.querySelector(':scope > template[data-template]');
        const contohNama = (tpl ? tpl.content : baris).querySelector('[name]')?.getAttribute('name') || '';
        const dasar = segmen(contohNama)[0];
        const isi = data[dasar];
        const n = Math.max(isArr(isi) ? isi.length : (isObj(isi) ? Object.keys(isi).length : 0), parseInt(rep.dataset.min ?? '1', 10));

        if (tpl) {
            baris.querySelectorAll(':scope > [data-row]').forEach((r) => r.remove());
            const ph = tpl.dataset.placeholder || '__i__';
            for (let i = 0; i < n; i++) baris.insertAdjacentHTML('beforeend', tpl.innerHTML.replaceAll(ph, String(repSeq++)));
        } else {
            const rows = [...baris.querySelectorAll(':scope > [data-row]')];
            rows.slice(1).forEach((r) => r.remove());
            for (let i = 1; i < n; i++) { const r = rows[0].cloneNode(true); clearRow(r); baris.appendChild(r); }
        }
        updateEmpty(rep);
    }

    function isiForm(tab) {
        const form = formTab(tab);
        const simpan = state.ropa[tab];
        const data = simpan !== undefined ? klon(simpan) : nilaiAwal(tab);
        if (tab === 'pemetaan') Object.assign(data, R.penerima(data));
        if (tab === 'siklus') {
            const pg = R.pengamanan(data);
            for (const k of Object.keys(pg)) data[`pengamanan_${k}`] = pg[k];
        }

        form.querySelectorAll('.error').forEach((x) => x.remove());
        form.querySelectorAll('[data-repeater]').forEach((rep) => siapkanRepeater(rep, data));

        for (const { el, jalur, anggota } of petaElemen(form, (x) => x.type !== 'hidden')) {
            const v = ambil(data, jalur);
            if (el.type === 'checkbox' && anggota) el.checked = isArr(v) && v.map(String).includes(el.value);
            else if (el.type === 'checkbox') el.checked = ['1', 1, true, 'true', 'on', 'yes'].includes(v);
            else if (el.type === 'radio') el.checked = v !== null && v !== undefined && String(v) === el.value;
            else if (el.tagName === 'SELECT') { el.value = v ?? ''; if (el.selectedIndex < 0) el.selectedIndex = 0; }
            else el.value = v ?? '';
        }

        (KAIT[tab] || (() => { }))(form, data);
    }

    /** Penyesuaian tampilan yang di server dihitung dari data sesi (lihat view ropa.tabs.*). */
    const KAIT = {
        dokumen(form) {
            const ro = form.querySelector('input.ro');
            if (ro) ro.value = state.ropa.nomor || 'Dibuat otomatis saat pertama kali menyimpan';
        },
        pemetaan(form, data) {
            const anak = form.querySelector('[data-anak-otomatis]');
            if (anak) anak.checked = ['1', 1, true].includes(data.data_anak);
            form.querySelectorAll('[data-ket-toggle]').forEach((cb) => {
                const box = form.querySelector(`[data-ket-for="${cb.dataset.ketToggle}"]`);
                if (box) box.hidden = !cb.checked;
            });
            syncTransferData();
        },
        hak(form, data) {
            // ropa/tabs/hak.blade.php: peringatan bila Tab III memakai consent tetapi hak tarik persetujuan tidak dicentang
            const warn = form.querySelector('.alert.warn');
            const pakaiConsent = (state.ropa.aktivitas?.dasar || []).includes('consent');
            if (warn) warn.hidden = !(pakaiConsent && !(data.hak || []).includes('tarik_persetujuan'));
            const tombol = form.querySelector('[data-check-all]');
            if (tombol) {
                const boxes = [...form.querySelectorAll(`input[name="${tombol.dataset.checkAll}"]`)];
                tombol.textContent = boxes.length && boxes.every((b) => b.checked) ? 'Hapus semua centang' : 'Centang semua';
            }
        },
        risiko(form) {
            // Teks disalin dari ropa/tabs/risiko.blade.php
            const ropa = state.ropa;
            const tab3Ada = ropa.pemetaan !== undefined;
            const adaSpesifik = filled(ropa.pemetaan?.jenis_spesifik);
            const estimasi = ropa.pemetaan?.estimasi_subjek ?? null;
            const tab4Ada = ropa.hak !== undefined;
            const hakKurang = R.hakTidakDifasilitasi(ropa);
            const labels = [...form.querySelectorAll('fieldset .checks > label.check')];
            Object.keys(S.labels.risiko).forEach((key, i) => {
                const lab = labels[i];
                if (!lab) return;
                const cb = lab.querySelector('input');
                const hint = lab.querySelector('small.hint');
                if (key === K.indikator_otomatis) {
                    cb.checked = adaSpesifik;
                    if (hint) hint.textContent = '(otomatis dari Tab IV: ' + (!tab3Ada ? 'Tab IV belum disimpan' : (adaSpesifik ? 'terdapat data pribadi spesifik' : 'tidak ada data pribadi spesifik')) + ')';
                } else if (key === K.indikator_hak) {
                    cb.checked = hakKurang.length > 0;
                    if (hint) hint.textContent = '(otomatis dari Tab V: ' + (!tab4Ada ? 'Tab V belum disimpan' : (hakKurang.length ? hakKurang.length + ' hak subjek tidak difasilitasi' : 'seluruh hak subjek difasilitasi')) + ')';
                } else if (key === 'skala_besar') {
                    let h = lab.querySelector('small.hint');
                    if (estimasi !== null) {
                        if (!h) { h = document.createElement('small'); h.className = 'hint'; lab.querySelector('span').append(' ', h); }
                        h.textContent = `(estimasi subjek data di Tab IV: ${angkaId(estimasi)} orang)`;
                    } else if (h) h.remove();
                }
            });
            form.querySelector('[data-hasil-risiko]')?.remove();
            if (ropa.risiko !== undefined) {
                const div = document.createElement('div');
                div.dataset.hasilRisiko = '';
                div.innerHTML = R.wajibDpia(ropa)
                    ? '<div class="alert err"><strong>Hasil:</strong> terdapat indikator risiko tinggi. Aktivitas ini wajib dilengkapi DPIA.</div>'
                    : '<div class="alert ok"><strong>Hasil:</strong> tidak ada indikator risiko tinggi. DPIA tidak diwajibkan.</div>';
                form.querySelector('fieldset').after(div);
            }
        },
    };

    /** Tempat @error di view: .field di dalam baris, baris repeater, atau .field/fieldset terdekat. */
    function wadahUntuk(el) {
        const row = el.closest('[data-row]');
        const f = el.closest('label.field, .field, fieldset');
        if (row) return f && row.contains(f) ? f : row;
        return f;
    }

    /** Tempatkan pesan galat di bawah isian yang sesuai (seperti @error di view). */
    function tampilkanGalat(form, galat, peta, indeksAsal) {
        form.querySelectorAll('.error').forEach((x) => x.remove());
        const semua = petaElemen(form, () => true);
        for (const [kunci, msg] of Object.entries(galat)) {
            // Indeks setelah baris kosong dibuang → indeks baris di form (bisa bertingkat, mis. residual.ID.0.penanganan.1)
            const ks = kunci.split('.');
            let bersih = '';
            for (let i = 0; i < ks.length; i++) {
                const peta = indeksAsal[bersih];
                const asli = ks[i];
                if (peta && /^\d+$/.test(asli)) ks[i] = String(peta[+asli] ?? asli);
                bersih = bersih ? bersih + '.' + asli : asli;
            }
            const jalur = ks.join('.');

            let el = peta.get(jalur) || semua.find((x) => x.jalur === jalur || (x.anggota && x.jalur === jalur))?.el;
            let wadah = null;
            if (!el) {
                const awal = semua.find((x) => x.jalur.startsWith(jalur + '.'));
                if (awal) {
                    el = awal.el;
                    wadah = el.closest('[data-repeater]') || wadahUntuk(el);
                } else if (ks.length > 2) {   // isian di dalam baris yang tidak terkirim (mis. checkbox kosong)
                    const barisEl = semua.find((x) => x.jalur.startsWith(ks.slice(0, 2).join('.') + '.'))?.el.closest('[data-row]');
                    const target = barisEl && [...barisEl.querySelectorAll('[name]')].find((x) => segmen(x.name).slice(-2).includes(ks[2]));
                    if (target) { el = target; wadah = wadahUntuk(target); }
                }
            }
            if (!el) {
                const nama = ks[0];
                el = form.querySelector(`[name="${nama}"], [name="${nama}[]"], [name^="${nama}["]`);
                wadah = el ? (el.closest('[data-repeater]') || el.closest('fieldset, .field')) : null;
            }
            const sm = document.createElement('small');
            sm.className = 'error';
            sm.textContent = msg;
            if (!wadah && el) wadah = wadahUntuk(el);
            (wadah || form.querySelector('.actions')).appendChild(sm);
        }
        const pertama = form.querySelector('.error');
        pertama?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    // =====================================================================
    //  Simpan tab (RopaController::save)
    // =====================================================================
    function simpanTab(tab) {
        const form = formTab(tab);
        const { data: isi, peta } = kumpulkan(form);
        let data;
        try {
            data = dataTab(tab, isi);
        } catch (err) {
            if (!err.galat) throw err;
            galatAtas('Periksa kembali isian yang ditandai merah.');
            tampilkanGalat(form, err.galat, peta, err.indeksAsal || {});
            return;
        }
        state.ropa.nomor = state.ropa.nomor || nomorBaru();
        state.ropa[tab] = data;
        state.ropa.diperbarui = sekarangIso();
        urutkanRopa();
        tulis();

        const i = TABS.indexOf(tab);
        const next = TABS[i + 1] || tab;
        pesan('ok', S.tabs[tab] + ' tersimpan.' + (next !== tab ? ' Silakan lanjutkan ' + S.tabs[next] + '.' : ''));
        tampilkanTab(next, true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    /** Urutan kunci seperti sesi server: nomor, tab sesuai urutan simpan, diperbarui. */
    function urutkanRopa() {
        const r = state.ropa;
        const baru = { nomor: r.nomor };
        for (const [k, v] of Object.entries(r)) if (k !== 'nomor' && k !== 'diperbarui') baru[k] = v;
        if (r.diperbarui) baru.diperbarui = r.diperbarui;
        state.ropa = baru;
    }

    // =====================================================================
    //  Ekspor / impor JSON (DataController)
    // =====================================================================
    function unduhBerkas(nama, isi, tipe) {
        const url = URL.createObjectURL(new Blob([isi], { type: tipe }));
        const a = document.createElement('a');
        a.href = url; a.download = nama;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function ekspor() {
        if (!filled(state.ropa.nomor)) { galatAtas('Belum ada data untuk diekspor. Simpan minimal satu tab RoPA.'); return; }
        const isi = JSON.stringify({
            format: 'ropa-dpia', versi: 1, diekspor: sekarangIso(),
            ropa: state.ropa,
            dpia: state.dpia && Object.keys(state.dpia).length ? state.dpia : [],
        }, null, 4);
        unduhBerkas(state.ropa.nomor + '.json', isi, 'application/json;charset=utf-8');
    }

    function muat(teks, pesanOk, pakaiNomorBaru) {
        let inp;
        try { inp = JSON.parse(teks); } catch (x) { return galatAtas('File tidak dapat dibaca sebagai JSON yang valid.'); }
        if (!isObj(inp) || inp.format !== 'ropa-dpia') return galatAtas('File ini bukan hasil ekspor aplikasi RoPA & DPIA.');
        if (parseInt(inp.versi, 10) !== 1) return galatAtas('Versi format file tidak didukung.');

        let nomor = inp.ropa?.nomor;
        if (typeof nomor !== 'string' || !/^ROPA-\d{8}-[A-Z0-9]{6}$/.test(nomor)) return galatAtas('Nomor RoPA di dalam file tidak valid.');
        const nomorFile = nomor;
        if (pakaiNomorBaru) nomor = nomorBaru();

        const gagal = [];
        const ropa = { nomor };
        let dokumenOtomatis = false;
        const sumber = klon(inp.ropa);
        if (!isObj(sumber.dokumen)) { sumber.dokumen = R.dokumenDefault(sumber); dokumenOtomatis = true; }

        for (const [tab, label] of Object.entries(S.tabs)) {
            const isiTab = sumber[tab];
            if (!isObj(isiTab) && !isArr(isiTab)) continue;
            try { ropa[tab] = dataTab(tab, isArr(isiTab) ? {} : isiTab, true); }
            catch (err) { if (!err.galat) throw err; gagal.push('RoPA ' + label); }
        }
        const t = Date.parse(inp.ropa.diperbarui);
        ropa.diperbarui = typeof inp.ropa.diperbarui === 'string' && !isNaN(t) ? inp.ropa.diperbarui : sekarangIso();

        // DPIA: hanya bila RoPA hasil impor lengkap dan memang wajib DPIA (tab dimuat berurutan: VII bergantung pada VI)
        let dpia = {};
        const sumberDpia = isObj(inp.dpia) ? inp.dpia : {};
        const adaDpia = Object.keys(sumberDpia).some((k) => k !== 'diperbarui');
        if (adaDpia && R.lengkap(ropa) && R.wajibDpia(ropa)) {
            for (const [tab, label] of Object.entries(D.tabs)) {
                if (D.otomatis.includes(tab)) continue;
                const isiTab = sumberDpia[tab];
                if (!isObj(isiTab) && !isArr(isiTab)) continue;
                try { dpia[tab] = dataTabDpia(tab, isArr(isiTab) ? {} : isiTab, { ropa, dpia }); }
                catch (err) { if (!err.galat) throw err; gagal.push('DPIA ' + label); }
            }
            if (Object.keys(dpia).length) {
                const td = Date.parse(sumberDpia.diperbarui);
                dpia.diperbarui = typeof sumberDpia.diperbarui === 'string' && !isNaN(td) ? sumberDpia.diperbarui : sekarangIso();
            }
        } else if (adaDpia) {
            gagal.push('DPIA (RoPA hasil impor belum lengkap atau tidak mewajibkan DPIA)');
        }

        state = { ropa, dpia: Object.keys(dpia).length ? dpia : [] };
        tulis();
        tampilkanTab(TABS[0], true);
        pesan('ok', pesanOk.replace('%s', nomor)
            + (pakaiNomorBaru ? ` Nomor dokumen baru dibuat (nomor di file: ${nomorFile}).` : '')
            + (dokumenOtomatis ? ' Informasi Dokumen RoPA (Tab I) diisi otomatis versi 1.0; periksa dan sesuaikan.' : ''));
        if (gagal.length) galatAtas('Sebagian data tidak dimuat karena tidak lolos validasi: ' + gagal.join('; ') + '. Silakan isi ulang bagian tersebut.');
    }

    // =====================================================================
    //  PDF RoPA (view ropa/_isi.blade.php + ropa/pdf.blade.php)
    // =====================================================================
    /** LabelTte::kolom() */
    function kolomTtd(kunci, label, peran, jabatan, instansi, nama) {
        let html = `<div>${e(peran)}</div>`;
        if (label[kunci]) {
            const l = label[kunci];
            const skala = Math.min(200 / l.w, 70 / l.h);
            return html + `<div style="margin-top:6pt"><img src="${l.src}" alt="Label TTE" style="width:${(l.w * skala).toFixed(1)}pt;height:${(l.h * skala).toFixed(1)}pt"></div>`;
        }
        return html + `<div>${e(jabatan ?? '')}</div><div>${e(instansi ?? '')}</div><div class="ruang-ttd"></div>`
            + (filled(nama) ? `<div class="nama">${e(nama)}</div>` : '<div>(....................................)</div>');
    }

    function isiRopaPdf(ropa, pengesahan) {
        const L = S.labels;
        const o = ropa.organisasi, a = ropa.aktivitas, p = ropa.pemetaan, h = ropa.hak, s = ropa.siklus;
        const dok = ropa.dokumen || {};
        const yaTidak = (v) => (['1', 1, true].includes(v) ? 'Ya' : 'Tidak');
        const ya = (v) => ['1', 1, true].includes(v);
        const ml = (t) => nl2br(t);
        const kontak = (...xs) => xs.filter(filled).join(' / ');
        const li = (arr, f = (x) => e(x)) => arr.map((x) => `<li>${f(x)}</li>`).join('');
        const tr = (k, v) => `<tr><td class="k">${k}</td><td>${v}</td></tr>`;
        const indikator = R.indikatorAktif(ropa);
        const { transfer, pengungkapan } = R.penerima(p);

        const penerimaHtml = (daftar, denganNegara, kosong) => daftar.length
            ? daftar.map((t, i) => `<table class="kv penerima">
                <tr><td class="k" colspan="2" style="background:#f2f2f2">Penerima #${i + 1}</td></tr>
                ${tr('Organisasi Penerima', e(t.organisasi))}
                ${denganNegara ? tr('Negara Tujuan', e(S.negara[t.negara] ?? t.negara ?? '')) : ''}
                ${tr('Kontak / PIC Penerima', e(t.kontak))}
                ${tr('Tujuan Pengiriman', ml(t.tujuan))}
                ${tr('Mekanisme Pengiriman', ml(t.mekanisme))}
                ${tr('Data Pribadi yang Dikirim', `<ul>${li(Object.values(t.data || []), (k) => e(L.jenis[k] ?? k))}</ul>`)}
            </table>`).join('')
            : `<table class="kv"><tr><td>${kosong}</td></tr></table>`;

        const pg = R.pengamanan(s);
        const tte = pengesahan.label || {};

        return `
<h1>
    RECORD OF PROCESSING ACTIVITIES (RoPA)</h1>

<h2>I. INFORMASI DOKUMEN</h2>
<table class="kv">
    ${tr('Kode Dokumen (Nomor RoPA)', e(ropa.nomor))}
    ${tr('Versi Terakhir', e(R.versiTerakhir(ropa) ?? '-'))}
    ${tr('Tanggal Penyusunan', tglYmd(dok.tanggal_penyusunan))}
    ${tr('Tanggal Review Berikutnya', tglYmd(dok.tanggal_review))}
    ${tr('Status Dokumen', e(L.status_dokumen[dok.status_dokumen ?? ''] ?? '-'))}
    ${tr('Tanggal Terakhir Diperbarui', tglIso(ropa.diperbarui))}
</table>

<h3>Riwayat Perubahan Dokumen</h3>
<table class="grid">
    <tr><th style="width:12%">Versi</th><th style="width:22%">Tanggal</th><th>Deskripsi Perubahan</th><th style="width:26%">Disusun/Direvisi oleh</th></tr>
    ${(dok.riwayat || []).length ? dok.riwayat.map((rw) => `<tr><td class="c">${e(rw.versi)}</td><td>${tglYmd(rw.tanggal)}</td><td>${filled(rw.deskripsi) ? e(rw.deskripsi) : '-'}</td><td>${filled(rw.oleh) ? e(rw.oleh) : '-'}</td></tr>`).join('') : '<tr><td colspan="4">-</td></tr>'}
</table>

<h2 class="halaman-baru">II. INFORMASI ORGANISASI</h2>
<table class="kv">
    ${tr('Nama Pemerintah Daerah', e(R.namaPemda(o)))}
    ${tr('Nama Pengendali Data Pribadi', e(o.nama_instansi))}
    ${tr('Alamat Kantor Resmi', ml(o.alamat))}
    ${tr('Nomor Telepon / Email Resmi', e(kontak(o.telepon, o.email)))}
    ${tr('Pimpinan Pengendali Data Pribadi', e(o.nama_pengendali))}
    ${tr('Jabatan Pimpinan Pengendali Data Pribadi', e(o.jabatan_pengendali ?? '-'))}
    ${tr('Nama Pejabat Pelindung Data Pribadi (PPDP)', e(o.nama_ppdp))}
    ${tr('Jabatan PPDP', e(o.jabatan_ppdp ?? '-'))}
    ${tr('Kontak PPDP', e(kontak(o.ppdp_email, o.ppdp_hp)))}
    ${tr('Nama Koordinator PPDP Perangkat Daerah', e(o.koordinator_nama ?? '-'))}
    ${tr('Jabatan Koordinator PPDP', e(o.koordinator_jabatan ?? '-'))}
    ${tr('Kontak Koordinator PPDP', e(kontak(o.koordinator_email, o.koordinator_hp) || '-'))}
</table>

<h2 class="halaman-baru">III. AKTIVITAS &amp; LEGALITAS PEMROSESAN</h2>
<table class="kv">
    ${tr('Nama Aktivitas Pemrosesan', e(a.nama_aktivitas))}
    ${tr('Deskripsi Aktivitas Pemrosesan', `<ol>${li(a.tahapan)}</ol>`)}
    ${tr('Tujuan Pemrosesan', ml(a.tujuan))}
    ${tr('Dasar Pemrosesan<br><span style="font-weight:normal">(Pasal 20 ayat (2) UU PDP)</span>', `<ul>${li(a.dasar, (k) => `${e(L.dasar[k] ?? k)}
                        (${e(K.pasal_dasar[k] ?? '')})`)}</ul>`)}
    ${tr('Referensi Dasar Hukum', `<ol>${li(a.referensi_hukum)}</ol>`)}
</table>

<h2 class="halaman-baru">IV. PEMETAAN ALIRAN DATA PRIBADI</h2>
<table class="kv">
    ${tr('Kategori Subjek Data', `<ul>${li(p.kategori_subjek)}</ul>`)}
    ${tr('Melibatkan kelompok rentan (disabilitas, lansia dan lainnya)', yaTidak(p.kelompok_rentan) + (ya(p.kelompok_rentan) && filled(p.kelompok_rentan_keterangan) ? '. ' + ml(p.kelompok_rentan_keterangan) : ''))}
    ${tr('Melibatkan Data Pribadi Anak', yaTidak(p.data_anak) + (ya(p.data_anak) && filled(p.data_anak_keterangan) ? '. ' + ml(p.data_anak_keterangan) : ''))}
    ${tr('Estimasi Jumlah Subjek Data', angkaId(p.estimasi_subjek) + ' orang')}
    ${tr('Jenis Data Pribadi Umum<br><span style="font-weight:normal">(Pasal 4 ayat (3) UU PDP)</span>', filled(p.jenis_umum) ? `<ul>${li(p.jenis_umum, (k) => e(R.labelJenis(k, p)))}</ul>` : '-')}
    ${tr('Jenis Data Pribadi Spesifik<br><span style="font-weight:normal">(Pasal 4 ayat (2) UU PDP)</span>', filled(p.jenis_spesifik) ? `<ul>${li(p.jenis_spesifik, (k) => e(R.labelJenis(k, p)))}</ul>` : 'Tidak ada')}
</table>

<h3>Sumber Pengumpulan &amp; Lokasi Penyimpanan Data</h3>
<table class="grid">
    <tr><th style="width:5%">No</th><th>Sumber Pengumpulan</th><th>Lokasi Penyimpanan</th></tr>
    ${(p.pengumpulan || []).map((row, i) => `<tr><td class="no">${i + 1}</td><td>${e(row.sumber)}</td><td>${e(row.lokasi)}</td></tr>`).join('')}
</table>

<h3>Transfer Data Pribadi ke Luar Wilayah Hukum Indonesia</h3>
${penerimaHtml(transfer, true, 'Tidak ada transfer Data Pribadi ke luar wilayah hukum Indonesia.')}

<h3>Pengungkapan/Penyampaian Data Pribadi kepada Pihak Lain</h3>
${penerimaHtml(pengungkapan, false, 'Tidak ada pengungkapan/penyampaian Data Pribadi kepada pihak lain.')}

<h2 class="halaman-baru">V. PEMENUHAN HAK SUBJEK DATA PRIBADI</h2>
<table class="kv">
    ${tr('Jenis Hak yang Difasilitasi', `<ol>${li(h.hak, (k) => e(L.hak[k] ?? k))}</ol>`)}
    ${tr('Mekanisme / Kanal Permohonan Hak Subjek Data', ml(h.mekanisme_hak))}
</table>

<h2 class="halaman-baru">VI. SIKLUS HIDUP &amp; KEAMANAN DATA</h2>
<table class="kv">
    ${tr('Masa Retensi Data', e(s.masa_retensi))}
    ${tr('Metode Pemusnahan Data', ml(s.metode_pemusnahan))}
    ${Object.entries(K.kelompok_pengamanan).map(([kel, judul]) => tr(e(judul), pg[kel].length ? `<ol>${li(pg[kel])}</ol>` : '-')).join('')}
    ${tr('Status Siklus Hidup', e(L.status_siklus[s.status_siklus] ?? s.status_siklus))}
</table>

<h2 class="halaman-baru">VII. INDIKATOR RISIKO TINGGI</h2>
<table class="kv">
    ${tr('Indikator yang Terpenuhi<br><span style="font-weight:normal">(Pasal 34 ayat (2) UU PDP)</span>', !indikator.length ? 'Tidak ada indikator risiko tinggi yang terpenuhi.'
        : `<ul>${li(indikator, (k) => e(L.risiko[k] ?? k)
            + (k === K.indikator_otomatis ? ' <em>(berdasarkan jenis data pada bagian IV)</em>' : '')
            + (k === K.indikator_hak ? ' <em>(berdasarkan hak subjek yang tidak difasilitasi pada bagian V)</em>' : ''))}</ul>`)}
</table>
<div class="kesimpulan">
    Kesimpulan:
    ${R.wajibDpia(ropa)
        ? 'Aktivitas pemrosesan ini WAJIB dilengkapi dengan Penilaian Dampak Pelindungan Data Pribadi (DPIA).'
        : 'Aktivitas pemrosesan ini tidak memenuhi indikator risiko tinggi; DPIA tidak diwajibkan.'}
</div>

<div class="blok-pengesahan">
    <div class="pengesahan">
        Tanggal Pengesahan<br>
        ${e(pengesahan.lokasi)}, ${e(pengesahan.tanggal)}
    </div>
    <table class="ttd">
        <tr>
            <td style="width:50%">${kolomTtd('koordinator', tte, 'Disusun & Diinventarisasi oleh,', 'Koordinator PPDP', o.nama_instansi ?? '', o.koordinator_nama ?? null)}</td>
            <td style="width:50%">${kolomTtd('ppdp', tte, 'Diverifikasi & Direkomendasikan oleh,', 'Pejabat Pelindung Data Pribadi (PPDP)', R.namaPemda(o), o.nama_ppdp ?? null)}</td>
        </tr>
        <tr>
            <td colspan="2" style="width:100%; padding-top:20pt">${kolomTtd('pengendali', tte, 'Disetujui dan Disahkan oleh,', o.jabatan_pengendali ?? '', 'selaku Pengendali Data Pribadi Perangkat Daerah', o.nama_pengendali ?? null)}</td>
        </tr>
    </table>
</div>`;
    }

    /**
     * Dokumen cetak: margin & label sama dengan ropa/pdf.blade.php dan PdfFooter
     * (TERBATAS di kanan atas, "Halaman x dari y" ±3,5 cm dari tepi bawah, di atas area footer TTE 3 cm).
     */
    function dokumenCetak(judul, isi, cssIsi, kelas, opsi = {}) {
        const labelAtas = opsi.label ?? 'TERBATAS';
        const margin = opsi.margin ?? '1.8cm 1.6cm 4cm 1.6cm';
        return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>${e(judul)}</title><style>
@page {
    size: A4 portrait;
    margin: ${margin};
    @top-right { content: "${labelAtas}"; font: bold 9pt Helvetica, Arial, sans-serif; letter-spacing: 1.5pt; text-align: center; width: ${opsi.lebarLabel ?? '2.75cm'}; height: .55cm; margin: auto 0 .55cm auto; padding: 0; border: .75pt solid #000; }
    @bottom-right { content: "Halaman " counter(page) " dari " counter(pages); font: 7.5pt Helvetica, Arial, sans-serif; vertical-align: top; padding-top: .45cm; }
}
html, body { margin: 0; padding: 0; }
body { font-family: Helvetica, Arial, sans-serif; font-size: 9.5pt; color: #000; line-height: 1.35; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
table { page-break-inside: auto; } tr { page-break-inside: avoid; }
${cssIsi}
</style></head><body><div class="${kelas}">${isi}</div></body></html>`;
    }

    function cetak(judul, html) {
        document.querySelector('iframe[data-cetak]')?.remove();
        const fr = document.createElement('iframe');
        fr.dataset.cetak = '';
        fr.setAttribute('aria-hidden', 'true');
        fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
        const judulAsli = document.title;
        fr.onload = () => {
            document.title = judul;   // Chrome memakai judul ini sebagai nama file PDF
            const w = fr.contentWindow;
            w.addEventListener('afterprint', () => { document.title = judulAsli; });
            setTimeout(() => { w.focus(); w.print(); setTimeout(() => { document.title = judulAsli; }, 2000); }, 50);
        };
        fr.srcdoc = html;
        document.body.appendChild(fr);
    }

    /** LabelTte::ambil() + olah(): PNG/JPG ≤ batas KB, maks 4000×2000 piksel, di-encode ulang ke PNG. */
    function bacaLabel(file) {
        return new Promise((resolve, reject) => {
            if (!file) return reject('Unggah gambar label TTE untuk setiap penandatangan yang dicentang TTE.');
            if (!['image/png', 'image/jpeg'].includes(file.type) && !/\.(png|jpe?g)$/i.test(file.name)) return reject('Label TTE harus berupa gambar PNG atau JPG.');
            if (file.size > K.tte_maks_kb * 1024) return reject(`Ukuran gambar label TTE maksimal ${K.tte_maks_kb} KB.`);
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(url);
                const w = img.naturalWidth, h = img.naturalHeight;
                if (w < 1 || h < 1 || w * h > 4000 * 2000) return reject('Gambar label TTE tidak dapat dibaca. Gunakan file PNG atau JPG yang valid (maks. 4000×2000 piksel).');
                const c = document.createElement('canvas');
                c.width = w; c.height = h;
                c.getContext('2d').drawImage(img, 0, 0);
                resolve({ src: c.toDataURL('image/png'), w, h });
            };
            img.onerror = () => { URL.revokeObjectURL(url); reject('Gambar label TTE tidak dapat dibaca. Gunakan file PNG atau JPG yang valid (maks. 4000×2000 piksel).'); };
            img.src = url;
        });
    }

    async function cetakRopa(form) {
        const galat = form.querySelector('[data-galat-pdf]');
        const tunjuk = (t) => { galat.textContent = t; galat.hidden = !t; };
        tunjuk('');
        const ropa = state.ropa;
        if (!R.lengkap(ropa)) return tunjuk('Lengkapi seluruh tab RoPA terlebih dahulu.');
        if (!R.koordinatorLengkap(ropa)) return tunjuk('Lengkapi data Koordinator PPDP di Tab II terlebih dahulu.');

        const lokasi = form.lokasi.value.trim();
        const tanggal = form.tanggal.value;
        if (!lokasi || lokasi.length > 100 || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
            return tunjuk('Lokasi dan tanggal pengesahan wajib diisi dengan benar sebelum mencetak PDF.');
        }
        const tte = [...form.querySelectorAll('[data-tte-cek]:checked')].map((c) => c.value);
        const label = {};
        try {
            for (const k of tte) label[k] = await bacaLabel(form.querySelector(`input[name="tte_label[${k}]"]`)?.files?.[0]);
        } catch (pesanGalat) { return tunjuk(String(pesanGalat)); }

        const pengesahan = { lokasi, tanggal: tglYmd(tanggal), label };
        const css = document.getElementById('pdf-css-ropa').innerHTML;
        cetak('RoPA-' + ropa.nomor, dokumenCetak('RoPA ' + ropa.nomor, isiRopaPdf(ropa, pengesahan), css, 'dok-ropa'));
        form.closest('dialog')?.close();
    }

    // =====================================================================
    //  Event
    // =====================================================================
    document.addEventListener('click', (ev) => {
        const a = ev.target.closest('[data-tab]');
        if (a) { ev.preventDefault(); tampilkanTab(a.dataset.tab); window.scrollTo({ top: 0 }); return; }
        const ek = ev.target.closest('[data-ekspor]');
        if (ek) { ev.preventDefault(); ekspor(); return; }
        const pdf = ev.target.closest('[data-open-dialog="dialog-pdf"], [data-open-dialog="dialog-pdf-dpia"]');
        if (pdf) {
            const f = document.querySelector(`#${pdf.dataset.openDialog} form`);
            if (!f.tanggal.value) f.tanggal.value = hariIni();
            perbaruiNamaTte(f);
            f.querySelector('[data-galat-pdf]').hidden = true;
        }
        const keb = ev.target.closest('[data-kebijakan]');
        if (keb) { ev.preventDefault(); cetakKebijakan(); return; }
    });

    function perbaruiNamaTte(f) {
        const o = state.ropa.organisasi || {};
        const nama = { koordinator: o.koordinator_nama, ppdp: o.nama_ppdp, pengendali: o.nama_pengendali };
        f.querySelectorAll('[data-tte-item]').forEach((item) => {
            const cb = item.querySelector('[data-tte-cek]');
            const span = cb.nextElementSibling;
            span.querySelector('small.hint')?.remove();
            if (filled(nama[cb.value])) {
                const sm = document.createElement('small');
                sm.className = 'hint';
                sm.textContent = `(${nama[cb.value]})`;
                span.append(' ', sm);
            }
        });
    }

    document.addEventListener('submit', (ev) => {
        const f = ev.target;
        if (f.matches('form[data-ropa-tab]')) { ev.preventDefault(); simpanTab(f.dataset.ropaTab); return; }
        if (!f.dataset.aksi) return;
        ev.preventDefault();
        const tutup = () => f.closest('dialog')?.close();

        if (f.dataset.aksi === 'pdf-ropa') { cetakRopa(f); return; }
        if (f.dataset.aksi === 'pdf-dpia') { cetakDpia(f); return; }

        if (f.dataset.aksi === 'impor') {
            const berkas = f.querySelector('input[type=file]').files[0];
            const nomorBaruDipilih = f.querySelector('input[name=nomor]:checked')?.value === 'baru';
            tutup();
            if (!berkas) return galatAtas('Pilih file JSON yang akan diimpor.');
            if (berkas.size > 1024 * 1024) return galatAtas('Ukuran file maksimal 1 MB.');
            if (!/\.json$/i.test(berkas.name)) return galatAtas('File harus berekstensi .json.');
            const r = new FileReader();
            r.onload = () => { muat(String(r.result), 'Data %s berhasil diimpor.', nomorBaruDipilih); f.reset(); };
            r.onerror = () => galatAtas('File tidak dapat dibaca.');
            r.readAsText(berkas, 'utf-8');
            return;
        }
        if (f.dataset.aksi === 'impor-contoh') {
            tutup();
            muat(JSON.stringify(S.contoh), 'Contoh data %s berhasil dimuat. Silakan ubah sesuai layanan Anda.', f.querySelector('input[name=nomor]:checked')?.value !== 'file');
            return;
        }
        if (f.dataset.aksi === 'sesi-baru') {
            tutup();
            state = { ropa: {}, dpia: [] };
            try { localStorage.removeItem(KUNCI); } catch (x) { /* abaikan */ }
            tampilkanTab(TABS[0], true);
            pesan('ok', 'Sesi sebelumnya telah diakhiri dan seluruh data (RoPA, DPIA) dihapus dari browser ini.');
        }
    });

    /* @dpia */

    /** #tab → RoPA, #dpia/tab → DPIA */
    function rute(simpanPesan) {
        const h = decodeURIComponent(location.hash.slice(1));
        if (h.startsWith('dpia')) bukaDpia(h.split('/')[1] || Object.keys(D.tabs)[0], simpanPesan);
        else tampilkanTab(h || TABS[0], simpanPesan);
    }
    window.addEventListener('hashchange', () => rute());

    // Persetujuan penggunaan (sekali per browser)
    (function persetujuan() {
        let sudah = false;
        try { sudah = localStorage.getItem(KUNCI_SETUJU) === '1'; } catch (x) { /* abaikan */ }
        if (sudah) return;
        const dlg = document.getElementById('dialog-persetujuan');
        const cek = dlg.querySelector('[data-setuju]');
        const mulai = dlg.querySelector('[data-mulai]');
        dlg.addEventListener('cancel', (ev) => ev.preventDefault());
        cek.addEventListener('change', () => { mulai.disabled = !cek.checked; });
        mulai.addEventListener('click', () => {
            try { localStorage.setItem(KUNCI_SETUJU, '1'); } catch (x) { /* abaikan */ }
            dlg.close();
        });
        dlg.showModal();
    })();

    // Uji otomatis (Chrome headless) memakai objek ini; tidak dipakai pengguna.
    window.__offline = { dataTab, dataTabDpia, validasi, kumpulkan, muat, isiRopaPdf, isiDpiaPdf, isiKebijakanPdf, dokumenCetak, renderTabDpia, state: () => state, R, MR, RD };

    rute();
})();
