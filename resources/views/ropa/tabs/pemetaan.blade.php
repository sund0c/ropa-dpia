@php
    // Setelah validasi gagal, pakai input terakhir; kalau tidak, pakai data tersimpan.
    $hasOld = session()->hasOldInput();
    $pick = fn(string $key, $default = []) => $hasOld ? old($key, $default) : $d[$key] ?? $default;

    $jenisUmum = (array) $pick('jenis_umum');
    $jenisSpesifik = (array) $pick('jenis_spesifik');
    $pengumpulan = $pick('pengumpulan') ?: [['sumber' => '', 'lokasi' => '']];
    // Data lama (sebelum dipisah) otomatis dipindah ke Pengungkapan, lihat RopaController::penerima()
    ['transfer' => $transfer, 'pengungkapan' => $pengungkapan] = \App\Http\Controllers\RopaController::penerima([
        'transfer'     => (array) $pick('transfer'),
        'pengungkapan' => (array) $pick('pengungkapan'),
    ]);
    $semuaJenis = $options['jenis_umum'] + $options['jenis_spesifik'];
    $dataAnak = (bool) $pick('data_anak', false);

    // Keterangan untuk jenis data tertentu (RopaController::KETERANGAN_JENIS), tampil bila dicentang
    $ketJenis = [
        'kombinasi' => ['Keterangan data yang dimaksud', 'Contoh: KTP (NIK, nama, alamat, tempat/tanggal lahir) dan Kartu Keluarga'],
        'lainnya'   => ['Keterangan data yang dimaksud', 'Sebutkan jenis data dan peraturan perundang-undangan yang mengaturnya'],
    ];
@endphp

<x-repeater name="kategori_subjek" label="Kategori Subjek Data" :items="$d['kategori_subjek'] ?? []" required hint="Satu kategori satu isian."
    placeholder="Contoh: Pemohon beasiswa (masyarakat umum)" add-label="+ Tambah kategori" />

<div class="field">
    <label class="check">
        <input type="hidden" name="kelompok_rentan" value="0">
        <input type="checkbox" name="kelompok_rentan" value="1" data-ket-toggle="kelompok_rentan" @checked($pick('kelompok_rentan', false))>
        Pemrosesan melibatkan kelompok rentan (disabilitas, lansia dan lainnya)
    </label>
    <label class="field" data-ket-for="kelompok_rentan" style="margin:.2rem 0 .6rem 1.6rem" @if (! (bool) $pick('kelompok_rentan', false)) hidden @endif>
        <span>Mekanisme/Keterangan</span>
        <textarea name="kelompok_rentan_keterangan" rows="3" maxlength="2000" placeholder="Contoh: Mempunyai fitur web accessibility di website, yaitu pembaca layar/Text-to-Speech, teks alternatif (alt text), pengaturan tampilan & teks.">{{ $pick('kelompok_rentan_keterangan', '') }}</textarea>
        @error('kelompok_rentan_keterangan') <small class="error">{{ $message }}</small> @enderror
    </label>
    <label class="check">
        <input type="hidden" name="data_anak" value="0">
        <input type="checkbox" name="data_anak" value="1" data-anak-toggle data-ket-toggle="data_anak" @checked($dataAnak)> Pemrosesan
        melibatkan Data Pribadi Anak
    </label>
    <label class="field" data-ket-for="data_anak" style="margin:.2rem 0 .6rem 1.6rem" @if (! (bool) $pick('data_anak', false)) hidden @endif>
        <span>Mekanisme/Keterangan</span>
        <textarea name="data_anak_keterangan" rows="3" maxlength="2000" placeholder="Contoh: Data anak hanya diproses dengan persetujuan orang tua/wali yang diverifikasi melalui Kartu Keluarga.">{{ $pick('data_anak_keterangan', '') }}</textarea>
        @error('data_anak_keterangan') <small class="error">{{ $message }}</small> @enderror
    </label>
</div>

<x-field name="estimasi_subjek" label="Estimasi Jumlah Subjek Data" type="number" min="0" step="1"
    :value="$d['estimasi_subjek'] ?? null" required hint="Perkiraan jumlah subjek data yang datanya sudah diproses sampai saat ini." />

<fieldset class="field">
    <legend>Jenis Data Pribadi Umum <small class="hint">(Pasal 4 ayat (3) UU PDP)</small></legend>
    <div class="checks">
        @foreach ($options['jenis_umum'] as $key => $label)
            <label class="check">
                <input type="checkbox" name="jenis_umum[]" value="{{ $key }}" data-jenis
                    @if (isset($ketJenis[$key])) data-ket-toggle="{{ $key }}" @endif
                    @checked(in_array($key, $jenisUmum, true))>
                {{ $label }}
            </label>
            @isset($ketJenis[$key])
                @include('ropa.tabs._keterangan-jenis', ['jenis' => $key, 'aktif' => in_array($key, $jenisUmum, true)])
            @endisset
        @endforeach
    </div>
</fieldset>

<fieldset class="field">
    <legend>Jenis Data Pribadi Spesifik <small class="hint">(Pasal 4 ayat (2) UU PDP)</small></legend>
    <div class="checks">
        @foreach ($options['jenis_spesifik'] as $key => $label)
            @if ($key === 'anak')
                {{-- Dikunci: mengikuti "Pemrosesan melibatkan Data Pribadi Anak"; nilainya ditetapkan server --}}
                <label class="check">
                    <input type="checkbox" value="anak" data-jenis data-anak-otomatis disabled
                        @checked($dataAnak)>
                    <span>{{ $label }}
                        <small class="hint">(otomatis mengikuti pilihan "Pemrosesan melibatkan Data Pribadi
                            Anak")</small>
                    </span>
                </label>
            @else
                <label class="check">
                    <input type="checkbox" name="jenis_spesifik[]" value="{{ $key }}" data-jenis
                        @if (isset($ketJenis[$key])) data-ket-toggle="{{ $key }}" @endif
                        @checked(in_array($key, $jenisSpesifik, true))>
                    {{ $label }}
                </label>
                @isset($ketJenis[$key])
                    @include('ropa.tabs._keterangan-jenis', ['jenis' => $key, 'aktif' => in_array($key, $jenisSpesifik, true)])
                @endisset
            @endif
        @endforeach
    </div>
    @if ($msg = $errors->first('jenis_umum') ?: $errors->first('jenis_spesifik'))
        <small class="error">{{ $msg }}</small>
    @endif
</fieldset>

{{-- Sumber pengumpulan + lokasi penyimpanan (berpasangan) --}}
<div class="field repeater" data-repeater>
    <label>Sumber Pengumpulan & Lokasi Penyimpanan Data <span class="req">*</span></label>
    <small class="hint">Satu baris untuk satu sumber, beserta lokasi penyimpanan data dari sumber tersebut.</small>

    <div class="pair-head"><span></span><span>Sumber pengumpulan</span><span>Lokasi penyimpanan</span><span></span>
    </div>
    <div class="rep-rows" data-rows>
        @foreach ($pengumpulan as $i => $row)
            @include('ropa.tabs._pengumpulan-row', ['i' => $i, 'row' => $row])
        @endforeach
    </div>
    <template data-template>
        @include('ropa.tabs._pengumpulan-row', ['i' => '__i__', 'row' => []])
    </template>

    <button type="button" class="secondary small" data-add>+ Tambah sumber</button>
    @error('pengumpulan')
        <small class="error">{{ $message }}</small>
    @enderror
</div>

{{-- Transfer ke luar wilayah hukum Indonesia (opsional, bisa banyak penerima) --}}
<div class="field repeater" data-repeater data-min="0">
    <label>Transfer Data Pribadi ke Luar Wilayah Hukum Indonesia</label>
    <small class="hint">Isi jika Data Pribadi dikirim ke penerima yang berada di luar wilayah hukum Negara Republik Indonesia. Kosongkan jika tidak ada.</small>

    <div class="rep-rows" data-rows>
        @foreach ($transfer as $i => $row)
            @include('ropa.tabs._transfer-row', ['f' => 'transfer', 'i' => $i, 'row' => $row])
        @endforeach
    </div>
    <p class="hint" data-empty @if (count($transfer)) hidden @endif>Belum ada penerima di luar negeri.</p>
    <template data-template>
        @include('ropa.tabs._transfer-row', ['f' => 'transfer', 'i' => '__i__', 'row' => []])
    </template>

    <button type="button" class="secondary small" data-add>+ Tambah penerima</button>
    @error('transfer')
        <small class="error">{{ $message }}</small>
    @enderror
</div>

{{-- Pengungkapan/penyampaian kepada pihak lain (opsional, bisa banyak penerima) --}}
<div class="field repeater" data-repeater data-min="0">
    <label>Pengungkapan/Penyampaian Data Pribadi kepada Pihak Lain</label>
    <small class="hint">Isi jika Data Pribadi diungkapkan, diberikan, atau dikirimkan kepada pihak lain. Kosongkan jika tidak ada.</small>

    <div class="rep-rows" data-rows>
        @foreach ($pengungkapan as $i => $row)
            @include('ropa.tabs._transfer-row', ['f' => 'pengungkapan', 'i' => $i, 'row' => $row])
        @endforeach
    </div>
    <p class="hint" data-empty @if (count($pengungkapan)) hidden @endif>Belum ada penerima.</p>
    <template data-template>
        @include('ropa.tabs._transfer-row', ['f' => 'pengungkapan', 'i' => '__i__', 'row' => []])
    </template>

    <button type="button" class="secondary small" data-add>+ Tambah penerima</button>
    @error('pengungkapan')
        <small class="error">{{ $message }}</small>
    @enderror
</div>
<script>
    // Mekanisme/Keterangan muncul bila kotaknya dicentang (kelompok rentan, data anak, jenis data tertentu)
    document.querySelectorAll('[data-ket-toggle]').forEach(cb => {
        const box = document.querySelector(`[data-ket-for="${cb.dataset.ketToggle}"]`);
        const sync = () => { if (box) box.hidden = ! cb.checked; };
        cb.addEventListener('change', sync);
        sync();
    });

    (function() {
        const toggle = document.querySelector('[data-anak-toggle]');
        const anak = document.querySelector('[data-anak-otomatis]');
        if (!toggle || !anak) return;

        toggle.addEventListener('change', () => {
            anak.checked = toggle.checked;
            // Perbarui pilihan "data yang dikirim" pada kartu penerima transfer
            if (typeof syncTransferData === 'function') syncTransferData();
        });
    })();
</script>
