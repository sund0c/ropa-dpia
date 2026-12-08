{{--
    Versi offline RoPA & DPIA: satu file HTML mandiri (tanpa server, tanpa internet).
    Form setiap tab dirender dari view yang SAMA dengan aplikasi (ropa.tabs.*), aturan validasi diambil dari
    controller (RopaController::spesifikasiOffline), lalu dijalankan oleh resources/offline/ropa-dpia.js.
    Dibuat oleh OfflineController@unduh; jangan menambahkan sumber eksternal (CDN, font web, dll.).
--}}
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>RoPA &amp; DPIA (Offline)</title>
    <style>
@include('layouts._app-css')
.offline-info { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: .6rem 1rem; margin-bottom: 1rem; font-size: .85rem; line-height: 1.5; }
.tabs a { cursor: pointer; }
    </style>
</head>
<body>
    <div class="wadah">
        <div class="kepala-app">
            <strong>Penyusunan RoPA &amp; DPIA</strong> · Versi Offline {{ $spek['versi'] }}
        </div>

        <main class="kartu">
            <noscript>
                <div class="alert err">Versi offline ini memerlukan JavaScript. Buka dengan Google Chrome atau Microsoft Edge.</div>
            </noscript>

            <div class="offline-info">
                Versi offline: berjalan sepenuhnya di browser tanpa internet. Isian tersimpan sementara di browser
                pada komputer ini; gunakan <strong>Ekspor data (JSON)</strong> untuk menyimpan ke file.
                File JSON dapat diimpor ke aplikasi daring maupun versi offline. Sumber: {{ $spek['sumber'] }}
            </div>

            <div data-pesan></div>

            <section data-modul="ropa">
            <h1>Record of Processing Activities (RoPA)</h1>

            <div class="meta">
                <strong>Nomor RoPA:</strong> <span data-nomor></span><br>
                <strong>Terakhir diperbarui:</strong> <span data-diperbarui></span>
            </div>

            <nav class="tabs">
                @foreach ($tabs as $key => $label)
                    <a href="#{{ $key }}" data-tab="{{ $key }}">{{ $label }}</a>
                @endforeach
            </nav>

            <div data-galat-atas></div>

            @foreach ($tabs as $key => $label)
                <form data-ropa-tab="{{ $key }}" novalidate hidden>
                    @include('ropa.tabs.' . $key, [
                        'd'    => [],
                        // Tab V: peringatan consent ikut dirender agar teksnya sama; ditampilkan/disembunyikan oleh JavaScript
                        'ropa' => $key === 'hak' ? ['aktivitas' => ['dasar' => ['consent']]] : [],
                    ])

                    <div class="actions">
                        <button type="submit">Simpan tab ini</button>
                        {{-- Sama dengan ropa/form: Kebijakan Privasi + (Lanjut ke DPIA bila wajib DPIA, selain itu Export PDF) --}}
                        <span data-aksi-lengkap hidden style="display:inline-flex;gap:.5rem;flex-wrap:wrap">
                            <button type="button" class="btn-garis" data-kebijakan>Kebijakan Privasi</button>
                            <a class="btn" href="#dpia/dokumen" data-ke-dpia>Lanjut ke DPIA →</a>
                            <button type="button" class="btn-hijau" data-open-dialog="dialog-pdf" data-export-ropa>Export PDF</button>
                        </span>
                    </div>
                </form>
            @endforeach

            <dialog id="dialog-pdf" class="dialog">
                <form data-aksi="pdf-ropa" novalidate>
                    <h3 style="margin-top:0">Pengesahan Dokumen</h3>
                    <p class="hint">Lokasi dan tanggal ini hanya dipakai untuk cetakan ini dan tidak disimpan.</p>

                    <div class="field">
                        <label for="pdf-lokasi">Lokasi pengesahan <span class="req">*</span></label>
                        <input id="pdf-lokasi" name="lokasi" required maxlength="100" placeholder="Contoh: Denpasar">
                    </div>

                    <div class="field">
                        <label for="pdf-tanggal">Tanggal pengesahan <span class="req">*</span></label>
                        <input id="pdf-tanggal" name="tanggal" type="date" required>
                    </div>
                    @include('partials.pilihan-tte', ['ropa' => []])
                    <p class="alert err" data-galat-pdf hidden></p>
                    <p class="hint">
                        PDF dibuat melalui jendela cetak browser: pilih <strong>Simpan sebagai PDF</strong> /
                        <strong>Save as PDF</strong>, ukuran kertas A4, dan biarkan opsi <em>Headers and footers</em> tidak dicentang.
                    </p>
                    <div class="actions">
                        <button type="button" class="secondary" data-close-dialog>Batal</button>
                        <button type="submit">Cetak PDF</button>
                    </div>
                </form>
            </dialog>

            </section>

            {{-- ============ DPIA (isi tab dirender oleh resources/offline/dpia.js) ============ --}}
            <section data-modul="dpia" hidden>
                <h1>Data Protection Impact Assessment (DPIA)</h1>
                <div class="meta">
                    <strong>Kode Dokumen:</strong> <span data-dpia-kode></span><br>
                    <strong>Referensi RoPA:</strong> <span data-dpia-referensi></span><br>
                    <strong>Terakhir diperbarui:</strong> <span data-dpia-diperbarui></span>
                </div>
                <nav class="tabs">
                    @foreach ($dpiaTabs as $key => $label)
                        <a href="#dpia/{{ $key }}" data-dpia-tab="{{ $key }}">{{ $label }}</a>
                    @endforeach
                </nav>
                <div data-dpia-galat-atas></div>
                <div data-dpia-panel></div>
                <div class="status-dpia" data-status-dpia></div>
                <p style="margin-top:1.5rem"><a href="#dokumen" data-ke-ropa>← Kembali ke RoPA</a></p>
            </section>

            <dialog id="dialog-pdf-dpia" class="dialog">
                <form data-aksi="pdf-dpia" novalidate>
                    <h3 style="margin-top:0">Pengesahan Dokumen</h3>
                    <p class="hint">Data ini hanya dipakai untuk cetakan ini dan tidak disimpan.</p>

                    <fieldset class="field">
                        <legend>Dokumen yang dicetak <span class="req">*</span></legend>
                        <div class="radios">
                            <label class="check"><input type="radio" name="cakupan" value="ropa" required> RoPA saja</label>
                            <label class="check"><input type="radio" name="cakupan" value="dpia"> DPIA saja</label>
                            <label class="check"><input type="radio" name="cakupan" value="keduanya" checked> RoPA dan DPIA</label>
                        </div>
                        <small class="hint">RoPA dan DPIA: RoPA dicetak lebih dulu, disusul DPIA dalam satu file PDF.</small>
                    </fieldset>

                    <div class="field">
                        <label for="dpia-lokasi">Lokasi <span class="req">*</span></label>
                        <input id="dpia-lokasi" name="lokasi" required maxlength="100" placeholder="Contoh: Denpasar">
                    </div>
                    <div class="field">
                        <label for="dpia-tanggal">Tanggal <span class="req">*</span></label>
                        <input id="dpia-tanggal" name="tanggal" type="date" required>
                    </div>
                    @include('partials.pilihan-tte', ['ropa' => []])
                    <p class="alert err" data-galat-pdf hidden></p>
                    <p class="hint">
                        PDF dibuat melalui jendela cetak browser: pilih <strong>Simpan sebagai PDF</strong> /
                        <strong>Save as PDF</strong>, ukuran kertas A4, dan biarkan opsi <em>Headers and footers</em> tidak dicentang.
                    </p>
                    <div class="actions">
                        <button type="button" class="secondary" data-close-dialog>Batal</button>
                        <button type="submit">Cetak PDF</button>
                    </div>
                </form>
            </dialog>

            <div style="margin-top:2rem">
                @include('partials.data-json', ['offline' => true])
            </div>
            <div style="margin-top:1rem">
                @include('partials.sesi-baru')
            </div>
        </main>
    </div>

    <dialog id="dialog-persetujuan" class="dialog dialog-lebar">
        <h2 style="margin-top:0">Pernyataan Penggunaan</h2>
        <ol class="persetujuan">
            <li>
                Aplikasi ini adalah alat bantu untuk mempermudah dalam pembuatan RoPA dan DPIA mengacu kepada
                <em>best practice</em> di Diskominfos Provinsi Bali. Dipersilakan menyesuaikan jika memiliki format
                dan kebijakan terkait isian RoPA dan DPIA ini.
            </li>
            <li>
                Versi offline ini berjalan sepenuhnya di browser dan tidak mengirim data ke server mana pun.
                Isian hanya tersimpan sementara di browser pada komputer ini sampai Anda memulai sesi baru.
            </li>
            <li>
                Seluruh data dan informasi yang dimasukkan oleh pengguna saat menggunakan aplikasi ini adalah
                tanggung jawab mutlak pengguna, termasuk kerahasiaan, integritas, dan ketersediaan data dan informasinya.
            </li>
        </ol>
        <p class="hint">Simpan pekerjaan dengan Ekspor data (JSON) dan unduh PDF sebelum membersihkan data browser.</p>
        <label class="check" style="margin:1rem 0">
            <input type="checkbox" data-setuju>
            <strong>Saya telah membaca, memahami, dan menyetujui pernyataan di atas.</strong>
        </label>
        <div class="actions">
            <span></span>
            <button type="button" data-mulai disabled>Setuju dan Mulai</button>
        </div>
    </dialog>

    <template id="pdf-css-ropa">@include('ropa._css')</template>
    <template id="pdf-css-dpia">@include('dpia._css')</template>
    <template id="pdf-css-kebijakan">@include('kebijakan._css')</template>

    <script type="application/json" id="spek">{!! json_encode($spek, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR) !!}</script>
    <script>
@include('layouts._app-js')
    </script>
    <script>
{!! $mesin !!}
    </script>
</body>
</html>
