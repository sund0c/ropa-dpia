<?php

namespace App\Http\Controllers;

use App\Support\LabelTte;
use App\Support\MetodologiRisiko;
use App\Support\Negara;

/**
 * Versi offline RoPA & DPIA: satu file HTML mandiri yang dibangkitkan dari view, aturan validasi,
 * dan teks yang sama dengan aplikasi. Setiap perubahan aplikasi otomatis ikut pada unduhan berikutnya.
 */
class OfflineController extends Controller
{
    /** Berkas yang menentukan isi versi offline (untuk penanda versi). */
    private const SUMBER = [
        'app/Http/Controllers/RopaController.php',
        'app/Http/Controllers/DpiaController.php',
        'app/Support/MetodologiRisiko.php',
        'app/Support/RingkasanDpia.php',
        'app/Support/DpiaStatus.php',
        'resources/views/dpia',
        'resources/views/kebijakan',
        'app/Http/Controllers/OfflineController.php',
        'resources/offline',
        'resources/views/ropa',
        'resources/views/offline',
        'resources/views/partials',
        'resources/views/layouts/_app-css.blade.php',
        'resources/views/layouts/_app-js.blade.php',
        'resources/data/contoh-ropa-dpia.json',
    ];

    public function unduh()
    {
        $versi = self::versi();

        $spek = [
            'versi'  => $versi,
            'sumber' => url('/'),
            'tabs'   => RopaController::TABS,
            'labels' => RopaController::labelsPdf(),
            'konstanta' => [
                'pasal_dasar'         => RopaController::PASAL_DASAR,
                'indikator_otomatis'  => RopaController::INDIKATOR_OTOMATIS,
                'indikator_hak'       => RopaController::INDIKATOR_HAK,
                'kelompok_pengamanan' => RopaController::KELOMPOK_PENGAMANAN,
                'field_koordinator'   => RopaController::FIELD_KOORDINATOR,
                'keterangan_jenis'    => RopaController::KETERANGAN_JENIS,
                'offline_dipilih'     => RopaController::OFFLINE_DIPILIH,
                'tte_maks_kb'         => LabelTte::MAKS_KB,
            ],
            'negara'   => Negara::DAFTAR,
            'validasi' => app(RopaController::class)->spesifikasiOffline() + [
                // Pesan bawaan Laravel untuk aturan yang tidak punya pesan khusus
                'lang' => trans('validation', [], 'en'),
            ],
            'contoh' => json_decode((string) file_get_contents(resource_path('data/contoh-ropa-dpia.json')), true),
            'hak_singkat' => RopaController::HAK_SINGKAT,
            'dpia' => [
                'tabs'     => DpiaController::TABS,
                'otomatis' => DpiaController::TABS_OTOMATIS,
                'opsional' => DpiaController::TABS_OPSIONAL,
                'options'  => [
                    'status'            => DpiaController::STATUS_DOKUMEN,
                    'risiko'            => RopaController::INDIKATOR_RISIKO,
                    'peran'             => DpiaController::PERAN_PIHAK,
                    'lokasi'            => DpiaController::LOKASI_PIHAK,
                    'jenis_umum'        => RopaController::JENIS_DATA_UMUM,
                    'jenis_spesifik'    => RopaController::JENIS_DATA_SPESIFIK,
                    'penilaian'         => DpiaController::PENILAIAN,
                    'jawaban'           => DpiaController::JAWABAN,
                    'status_kontrol'    => DpiaController::STATUS_KONTROL,
                    'jenis_kontrol'     => DpiaController::JENIS_KONTROL,
                    'keputusan'         => DpiaController::KEPUTUSAN,
                    'status_penanganan' => DpiaController::STATUS_PENANGANAN,
                    'efektivitas'       => DpiaController::EFEKTIVITAS,
                    'keputusan_akhir'   => DpiaController::KEPUTUSAN_AKHIR,
                ],
                'mr' => [
                    'kategori'        => MetodologiRisiko::KATEGORI,
                    'teks_putih'      => MetodologiRisiko::TEKS_PUTIH,
                    'siklus'          => MetodologiRisiko::SIKLUS,
                    'default_inheren' => MetodologiRisiko::DEFAULT_INHEREN,
                    'default'         => MetodologiRisiko::DEFAULT,
                ],
                'validasi' => app(DpiaController::class)->spesifikasiOffline(),
            ],
        ];

        $html = view('offline.ropa-dpia', [
            'spek'    => $spek,
            'tabs'    => RopaController::TABS,
            'dpiaTabs' => DpiaController::TABS,
            'tab'     => null,
            'options' => [
                'dasar'          => RopaController::DASAR_PEMROSESAN,
                'jenis_umum'     => RopaController::JENIS_DATA_UMUM,
                'jenis_spesifik' => RopaController::JENIS_DATA_SPESIFIK,
                'peran'          => RopaController::PERAN_PENERIMA,
                'hak'            => RopaController::HAK_SUBJEK,
                'status_siklus'  => RopaController::STATUS_SIKLUS,
                'risiko'         => RopaController::INDIKATOR_RISIKO,
                'status'         => DpiaController::STATUS_DOKUMEN,
            ],
            // Mesin RoPA + DPIA dalam satu lingkup (DPIA disisipkan pada penanda)
            'mesin' => str_replace(
                '/* @dpia */',
                (string) file_get_contents(resource_path('offline/dpia.js')),
                (string) file_get_contents(resource_path('offline/ropa-dpia.js'))
            ),
        ])->render();

        // File ini dibagikan ke banyak orang: buang token CSRF sesi pengunduh dari form bawaan partial
        $html = preg_replace('/<input type="hidden" name="_token" value="[^"]*"[^>]*>/', '', $html);

        return response($html, 200, [
            'Content-Type'        => 'text/html; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="RoPA-DPIA-offline-' . $versi . '.html"',
            'Cache-Control'       => 'no-store, private',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /** Penanda versi: tanggal perubahan terakhir berkas sumber (WITA), mis. 20261202-1430. */
    private static function versi(): string
    {
        $terakhir = 0;
        foreach (self::SUMBER as $rel) {
            $path = base_path($rel);
            $berkas = is_dir($path)
                ? iterator_to_array(new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($path, \FilesystemIterator::SKIP_DOTS)))
                : (is_file($path) ? [new \SplFileInfo($path)] : []);
            foreach ($berkas as $f) {
                $terakhir = max($terakhir, $f->getMTime());
            }
        }

        return now()->setTimestamp($terakhir ?: time())->timezone(config('app.timezone'))->format('Ymd-Hi');
    }
}
