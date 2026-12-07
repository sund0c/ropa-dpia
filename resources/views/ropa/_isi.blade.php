@php
    $o = $ropa['organisasi'];
    $a = $ropa['aktivitas'];
    $p = $ropa['pemetaan'];
    $h = $ropa['hak'];
    $s = $ropa['siklus'];

    $yaTidak = fn($v) => $v ? 'Ya' : 'Tidak';
    $multiline = fn($t) => nl2br(str_replace(['≤', '≥'], ['<span class="dv">≤</span>', '<span class="dv">≥</span>'], e((string) $t)));
    $tglIso = fn($iso) => \Carbon\Carbon::parse($iso)
        ->timezone(config('app.timezone'))
        ->locale('id')
        ->translatedFormat('d F Y, H:i') . ' WITA';

    $kontakInstansi = implode(' / ', array_filter([$o['telepon'] ?? null, $o['email'] ?? null]));
    $dok = (array) ($ropa['dokumen'] ?? []);
    $tglDok = fn($ymd) => filled($ymd) ? \Carbon\Carbon::parse($ymd)->locale('id')->translatedFormat('d F Y') : '-';
    $kontakPpdp = implode(' / ', array_filter([$o['ppdp_email'] ?? null, $o['ppdp_hp'] ?? null]));
@endphp

<h1>
    RECORD OF PROCESSING ACTIVITIES (RoPA)</h1>

{{-- ============ I ============ --}}
<h2>I. INFORMASI DOKUMEN</h2>
<table class="kv">
    <tr>
        <td class="k">Kode Dokumen (Nomor RoPA)</td>
        <td>{{ $ropa['nomor'] }}</td>
    </tr>
    <tr>
        <td class="k">Versi Terakhir</td>
        <td>{{ \App\Http\Controllers\RopaController::versiTerakhir($ropa) ?? '-' }}</td>
    </tr>
    <tr>
        <td class="k">Tanggal Penyusunan</td>
        <td>{{ $tglDok($dok['tanggal_penyusunan'] ?? null) }}</td>
    </tr>
    <tr>
        <td class="k">Tanggal Review Berikutnya</td>
        <td>{{ $tglDok($dok['tanggal_review'] ?? null) }}</td>
    </tr>
    <tr>
        <td class="k">Status Dokumen</td>
        <td>{{ $labels['status_dokumen'][$dok['status_dokumen'] ?? ''] ?? '-' }}</td>
    </tr>
    <tr>
        <td class="k">Tanggal Terakhir Diperbarui</td>
        <td>{{ $tglIso($ropa['diperbarui']) }}</td>
    </tr>
</table>

<h3>Riwayat Perubahan Dokumen</h3>
<table class="grid">
    <tr>
        <th style="width:12%">Versi</th>
        <th style="width:22%">Tanggal</th>
        <th>Deskripsi Perubahan</th>
        <th style="width:26%">Disusun/Direvisi oleh</th>
    </tr>
    @forelse ((array) ($dok['riwayat'] ?? []) as $rw)
        <tr>
            <td class="c">{{ $rw['versi'] }}</td>
            <td>{{ $tglDok($rw['tanggal'] ?? null) }}</td>
            <td>{{ filled($rw['deskripsi'] ?? null) ? $rw['deskripsi'] : '-' }}</td>
            <td>{{ filled($rw['oleh'] ?? null) ? $rw['oleh'] : '-' }}</td>
        </tr>
    @empty
        <tr><td colspan="4">-</td></tr>
    @endforelse
</table>

{{-- ============ II ============ --}}
<h2 class="halaman-baru">II. INFORMASI ORGANISASI</h2>
<table class="kv">
    <tr>
        <td class="k">Nama Pemerintah Daerah</td>
        <td>{{ \App\Http\Controllers\RopaController::namaPemda($o) }}</td>
    </tr>
    <tr>
        <td class="k">Nama Pengendali Data Pribadi</td>
        <td>{{ $o['nama_instansi'] }}</td>
    </tr>
    <tr>
        <td class="k">Alamat Kantor Resmi</td>
        <td>{!! $multiline($o['alamat']) !!}</td>
    </tr>
    <tr>
        <td class="k">Nomor Telepon / Email Resmi</td>
        <td>{{ $kontakInstansi }}</td>
    </tr>
    <tr>
        <td class="k">Pimpinan Pengendali Data Pribadi</td>
        <td>{{ $o['nama_pengendali'] }}</td>
    </tr>
    <tr>
        <td class="k">Jabatan Pimpinan Pengendali Data Pribadi</td>
        <td>{{ $o['jabatan_pengendali'] ?? '-' }}</td>
    </tr>
    <tr>
        <td class="k">Nama Pejabat Pelindung Data Pribadi (PPDP)</td>
        <td>{{ $o['nama_ppdp'] }}</td>
    </tr>
    <tr>
        <td class="k">Jabatan PPDP</td>
        <td>{{ $o['jabatan_ppdp'] ?? '-' }}</td>
    </tr>
    <tr>
        <td class="k">Kontak PPDP</td>
        <td>{{ $kontakPpdp }}</td>
    </tr>
    <tr>
        <td class="k">Nama Koordinator PPDP Perangkat Daerah</td>
        <td>{{ $o['koordinator_nama'] ?? '-' }}</td>
    </tr>
    <tr>
        <td class="k">Jabatan Koordinator PPDP</td>
        <td>{{ $o['koordinator_jabatan'] ?? '-' }}</td>
    </tr>
    <tr>
        <td class="k">Kontak Koordinator PPDP</td>
        <td>{{ implode(' / ', array_filter([$o['koordinator_email'] ?? null, $o['koordinator_hp'] ?? null])) ?: '-' }}</td>
    </tr>
</table>

{{-- ============ II ============ --}}
<h2 class="halaman-baru">III. AKTIVITAS &amp; LEGALITAS PEMROSESAN</h2>
<table class="kv">
    <tr>
        <td class="k">Nama Aktivitas Pemrosesan</td>
        <td>{{ $a['nama_aktivitas'] }}</td>
    </tr>
    <tr>
        <td class="k">Deskripsi Aktivitas Pemrosesan</td>
        <td>
            <ol>
                @foreach ($a['tahapan'] as $t)
                    <li>{{ $t }}</li>
                @endforeach
            </ol>
        </td>
    </tr>
    <tr>
        <td class="k">Tujuan Pemrosesan</td>
        <td>{!! $multiline($a['tujuan']) !!}</td>
    </tr>
    <tr>
        <td class="k">Dasar Pemrosesan<br><span style="font-weight:normal">(Pasal 20 ayat (2) UU PDP)</span></td>
        <td>
            <ul>
                @foreach ($a['dasar'] as $k)
                    <li>{{ $labels['dasar'][$k] ?? $k }}
                        ({{ \App\Http\Controllers\RopaController::PASAL_DASAR[$k] ?? '' }})
                    </li>
                @endforeach
            </ul>
        </td>
    </tr>
    <tr>
        <td class="k">Referensi Dasar Hukum</td>
        <td>
            <ol>
                @foreach ($a['referensi_hukum'] as $r)
                    <li>{{ $r }}</li>
                @endforeach
            </ol>
        </td>
    </tr>
</table>

{{-- ============ III ============ --}}
<h2 class="halaman-baru">IV. PEMETAAN ALIRAN DATA PRIBADI</h2>
<table class="kv">
    <tr>
        <td class="k">Kategori Subjek Data</td>
        <td>
            <ul>
                @foreach ($p['kategori_subjek'] as $k)
                    <li>{{ $k }}</li>
                @endforeach
            </ul>
        </td>
    </tr>
    <tr>
        <td class="k">Melibatkan kelompok rentan (disabilitas, lansia dan lainnya)</td>
        <td>{{ $yaTidak($p['kelompok_rentan']) }}@if ($p['kelompok_rentan'] && filled($p['kelompok_rentan_keterangan'] ?? null)). {!! $multiline($p['kelompok_rentan_keterangan']) !!}@endif</td>
    </tr>
    <tr>
        <td class="k">Melibatkan Data Pribadi Anak</td>
        <td>{{ $yaTidak($p['data_anak']) }}@if ($p['data_anak'] && filled($p['data_anak_keterangan'] ?? null)). {!! $multiline($p['data_anak_keterangan']) !!}@endif</td>
    </tr>
    <tr>
        <td class="k">Estimasi Jumlah Subjek Data</td>
        <td>{{ number_format($p['estimasi_subjek'], 0, ',', '.') }} orang</td>
    </tr>
    <tr>
        <td class="k">Jenis Data Pribadi Umum<br><span style="font-weight:normal">(Pasal 4 ayat (3) UU PDP)</span>
        </td>
        <td>
            @if (empty($p['jenis_umum'])) -
            @else
                <ul>
                    @foreach ($p['jenis_umum'] as $k)
                        <li>{{ \App\Http\Controllers\RopaController::labelJenis($k, $p) }}</li>
                    @endforeach
                </ul>
            @endif
        </td>
    </tr>
    <tr>
        <td class="k">Jenis Data Pribadi Spesifik<br><span style="font-weight:normal">(Pasal 4 ayat (2) UU
                PDP)</span></td>
        <td>
            @if (empty($p['jenis_spesifik'])) Tidak ada
            @else
                <ul>
                    @foreach ($p['jenis_spesifik'] as $k)
                        <li>{{ \App\Http\Controllers\RopaController::labelJenis($k, $p) }}</li>
                    @endforeach
                </ul>
            @endif
        </td>
    </tr>
</table>

<h3>Sumber Pengumpulan &amp; Lokasi Penyimpanan Data</h3>
<table class="grid">
    <tr>
        <th style="width:5%">No</th>
        <th>Sumber Pengumpulan</th>
        <th>Lokasi Penyimpanan</th>
    </tr>
    @foreach ($p['pengumpulan'] as $i => $row)
        <tr>
            <td class="no">{{ $i + 1 }}</td>
            <td>{{ $row['sumber'] }}</td>
            <td>{{ $row['lokasi'] }}</td>
        </tr>
    @endforeach
</table>

@php $penerima = \App\Http\Controllers\RopaController::penerima($p); @endphp
<h3>Transfer Data Pribadi ke Luar Wilayah Hukum Indonesia</h3>
@forelse ($penerima['transfer'] as $i => $t)
    <table class="kv penerima">
        <tr>
            <td class="k" colspan="2" style="background:#f2f2f2">Penerima #{{ $i + 1 }}</td>
        </tr>
        <tr>
            <td class="k">Organisasi Penerima</td>
            <td>{{ $t['organisasi'] }}</td>
        </tr>
        <tr>
            <td class="k">Negara Tujuan</td>
            <td>{{ \App\Support\Negara::nama($t['negara'] ?? null) }}</td>
        </tr>
        <tr>
            <td class="k">Kontak / PIC Penerima</td>
            <td>{{ $t['kontak'] }}</td>
        </tr>
        <tr>
            <td class="k">Tujuan Pengiriman</td>
            <td>{!! $multiline($t['tujuan']) !!}</td>
        </tr>
        <tr>
            <td class="k">Mekanisme Pengiriman</td>
            <td>{!! $multiline($t['mekanisme']) !!}</td>
        </tr>
        <tr>
            <td class="k">Data Pribadi yang Dikirim</td>
            <td>
                <ul>
                    @foreach ((array) $t['data'] as $k)
                        <li>{{ $labels['jenis'][$k] ?? $k }}</li>
                    @endforeach
                </ul>
            </td>
        </tr>
    </table>
@empty
    <table class="kv">
        <tr>
            <td>Tidak ada transfer Data Pribadi ke luar wilayah hukum Indonesia.</td>
        </tr>
    </table>
@endforelse

<h3>Pengungkapan/Penyampaian Data Pribadi kepada Pihak Lain</h3>
@forelse ($penerima['pengungkapan'] as $i => $t)
    <table class="kv penerima">
        <tr>
            <td class="k" colspan="2" style="background:#f2f2f2">Penerima #{{ $i + 1 }}</td>
        </tr>
        <tr>
            <td class="k">Organisasi Penerima</td>
            <td>{{ $t['organisasi'] }}</td>
        </tr>
        <tr>
            <td class="k">Kontak / PIC Penerima</td>
            <td>{{ $t['kontak'] }}</td>
        </tr>
        <tr>
            <td class="k">Tujuan Pengiriman</td>
            <td>{!! $multiline($t['tujuan']) !!}</td>
        </tr>
        <tr>
            <td class="k">Mekanisme Pengiriman</td>
            <td>{!! $multiline($t['mekanisme']) !!}</td>
        </tr>
        <tr>
            <td class="k">Data Pribadi yang Dikirim</td>
            <td>
                <ul>
                    @foreach ((array) $t['data'] as $k)
                        <li>{{ $labels['jenis'][$k] ?? $k }}</li>
                    @endforeach
                </ul>
            </td>
        </tr>
    </table>
@empty
    <table class="kv">
        <tr>
            <td>Tidak ada pengungkapan/penyampaian Data Pribadi kepada pihak lain.</td>
        </tr>
    </table>
@endforelse

{{-- ============ IV ============ --}}
<h2 class="halaman-baru">V. PEMENUHAN HAK SUBJEK DATA PRIBADI</h2>
<table class="kv">
    <tr>
        <td class="k">Jenis Hak yang Difasilitasi</td>
        <td>
            <ol>
                @foreach ($h['hak'] as $k)
                    <li>{{ $labels['hak'][$k] ?? $k }}</li>
                @endforeach
            </ol>
        </td>
    </tr>
    <tr>
        <td class="k">Mekanisme / Kanal Permohonan Hak Subjek Data</td>
        <td>{!! $multiline($h['mekanisme_hak']) !!}</td>
    </tr>
</table>

{{-- ============ V ============ --}}
<h2 class="halaman-baru">VI. SIKLUS HIDUP &amp; KEAMANAN DATA</h2>
<table class="kv">
    <tr>
        <td class="k">Masa Retensi Data</td>
        <td>{{ $s['masa_retensi'] }}</td>
    </tr>
    <tr>
        <td class="k">Metode Pemusnahan Data</td>
        <td>{!! $multiline($s['metode_pemusnahan']) !!}</td>
    </tr>
    @php $pg = \App\Http\Controllers\RopaController::pengamanan($s); @endphp
    @foreach (\App\Http\Controllers\RopaController::KELOMPOK_PENGAMANAN as $kel => $judul)
        <tr>
            <td class="k">{{ $judul }}</td>
            <td>
                @if ($pg[$kel])
                    <ol>
                        @foreach ($pg[$kel] as $x)
                            <li>{{ $x }}</li>
                        @endforeach
                    </ol>
                @else
                    -
                @endif
            </td>
        </tr>
    @endforeach
    <tr>
        <td class="k">Status Siklus Hidup</td>
        <td>{{ $labels['status_siklus'][$s['status_siklus']] ?? $s['status_siklus'] }}</td>
    </tr>
</table>

{{-- ============ VI ============ --}}
<h2 class="halaman-baru">VII. INDIKATOR RISIKO TINGGI</h2>
<table class="kv">
    <tr>
        <td class="k">Indikator yang Terpenuhi<br><span style="font-weight:normal">(Pasal 34 ayat (2) UU
                PDP)</span></td>
        <td>
            @if (empty($indikator)) Tidak ada indikator risiko tinggi yang
                terpenuhi.
            @else
                <ul>
                    @foreach ($indikator as $k)
                        <li>{{ $labels['risiko'][$k] ?? $k }}
                            @if ($k === \App\Http\Controllers\RopaController::INDIKATOR_OTOMATIS)
                                <em>(berdasarkan jenis data pada bagian IV)</em>
                            @elseif ($k === \App\Http\Controllers\RopaController::INDIKATOR_HAK)
                                <em>(berdasarkan hak subjek yang tidak difasilitasi pada bagian V)</em>
                            @endif
                        </li>
                    @endforeach
                </ul>
            @endif
        </td>
    </tr>
</table>
<div class="kesimpulan">
    Kesimpulan:
    {{ $wajibDpia
        ? 'Aktivitas pemrosesan ini WAJIB dilengkapi dengan Penilaian Dampak Pelindungan Data Pribadi (DPIA).'
        : 'Aktivitas pemrosesan ini tidak memenuhi indikator risiko tinggi; DPIA tidak diwajibkan.' }}
</div>

{{-- ============ PENGESAHAN & TANDA TANGAN ============ --}}
@php
$tte = (array) ($pengesahan['tte'] ?? []);
$label = (array) ($pengesahan['label'] ?? []);
$kolom = fn(string $k, string $peran, ?string $jabatan, ?string $instansi, ?string $nama) =>
\App\Support\LabelTte::kolom($k, $label, 200, $peran, $jabatan, $instansi, $nama);
@endphp
<div class="blok-pengesahan">
    <div class="pengesahan">
        Tanggal Pengesahan<br>
        {{ $pengesahan['lokasi'] }}, {{ $pengesahan['tanggal'] }}
    </div>

    <table class="ttd">
        <tr>
            <td style="width:50%">{!! $kolom('koordinator', 'Disusun & Diinventarisasi oleh,', 'Koordinator PPDP', $o['nama_instansi'] ?? '', $o['koordinator_nama'] ?? null) !!}</td>
            <td style="width:50%">{!! $kolom('ppdp', 'Diverifikasi & Direkomendasikan oleh,', 'Pejabat Pelindung Data Pribadi (PPDP)', \App\Http\Controllers\RopaController::namaPemda($o), $o['nama_ppdp'] ?? null) !!}</td>
        </tr>
        <tr>
            <td colspan="2" style="width:100%; padding-top:20pt">{!! $kolom('pengendali', 'Disetujui dan Disahkan oleh,', $o['jabatan_pengendali'] ?? '', 'selaku Pengendali Data Pribadi Perangkat Daerah', $o['nama_pengendali'] ?? null) !!}</td>
        </tr>
    </table>
</div>
