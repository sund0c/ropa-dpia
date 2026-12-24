@extends('layouts.aset')

@section('title', 'Persetujuan Penggunaan')

@section('content')
    <h1>Manajemen Aset TIK</h1>
    <p class="hint">Alat bantu pendataan aset Teknologi Informasi dan Komunikasi (TIK).</p>

    <noscript>
        <div class="alert err">Aplikasi ini memerlukan JavaScript. Aktifkan JavaScript di browser Anda.</div>
    </noscript>

    <dialog id="dialog-persetujuan" class="dialog dialog-lebar">
        <h2 style="margin-top:0">Pernyataan Penggunaan</h2>

        <ol class="persetujuan">
            <li>
                Aplikasi ini adalah alat bantu untuk mempermudah pendataan aset TIK. Dipersilakan menyesuaikan jika
                memiliki format dan kebijakan terkait pengelolaan aset TIK. Untuk acuan yang lebih up-to-date silahkan
                menggunakan referensi BSSN di
                <a href="https://drive.google.com/drive/folders/1emPA-37BShqvTnC6XzmklrAwezLqFtan" target="_blank" rel="noopener noreferrer" style="overflow-wrap:anywhere">https://drive.google.com/drive/folders/1emPA-37BShqvTnC6XzmklrAwezLqFtan</a>.
                Satu sesi digunakan untuk mendata satu aset.
            </li>
            <li>
                Dengan menggunakan aplikasi ini, pengguna memahami dan menyetujui bahwa aplikasi ini adalah alat bantu
                saja dan tidak melakukan penyimpanan data (sekali pakai).
            </li>
            <li>
                Seluruh data dan informasi yang dimasukkan oleh pengguna saat menggunakan aplikasi ini adalah
                tanggung jawab mutlak pengguna, termasuk kerahasiaan, integritas, dan ketersediaan data dan informasinya.
            </li>
        </ol>

        <p class="hint">
            Data sesi terhapus otomatis saat browser ditutup, saat memulai sesi baru, atau paling lambat 24 jam
            sejak sesi dimulai. Ekspor data sebelum menutup browser bila masih diperlukan.
        </p>

        <form method="POST" action="{{ route('aset.persetujuan.setuju') }}">
            @csrf
            <label class="check" style="margin:1rem 0">
                <input type="checkbox" name="setuju" value="1" data-setuju>
                <strong>Saya telah membaca, memahami, dan menyetujui pernyataan di atas.</strong>
            </label>
            @error('setuju') <small class="error">{{ $message }}</small> @enderror

            <p class="alert err" data-tolak-info hidden>
                Anda tidak dapat menggunakan aplikasi ini tanpa menyetujui pernyataan penggunaan.
                Silakan tutup halaman ini bila tidak setuju.
            </p>

            <div class="actions">
                <button type="button" class="secondary" data-tolak>Tidak Setuju</button>
                <button type="submit" data-mulai disabled>Setuju dan Mulai</button>
            </div>
        </form>
    </dialog>

    <script>
    (function () {
        const dlg   = document.getElementById('dialog-persetujuan');
        const cek   = dlg.querySelector('[data-setuju]');
        const mulai = dlg.querySelector('[data-mulai]');

        dlg.showModal();
        dlg.addEventListener('cancel', (e) => e.preventDefault());   // Esc tidak menutup popup

        cek.addEventListener('change', () => {
            mulai.disabled = !cek.checked;
            dlg.querySelector('[data-tolak-info]').hidden = true;
        });

        dlg.querySelector('[data-tolak]').addEventListener('click', () => {
            cek.checked = false;
            mulai.disabled = true;
            dlg.querySelector('[data-tolak-info]').hidden = false;
        });
    })();
    </script>
@endsection
