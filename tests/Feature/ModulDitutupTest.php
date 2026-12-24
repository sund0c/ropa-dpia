<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class ModulDitutupTest extends TestCase
{
    public function test_semua_route_modul_ditutup_dialihkan_ke_beranda_meski_sesi_lama_masih_ada(): void
    {
        $diuji = 0;

        foreach (Route::getRoutes() as $route) {
            if (! preg_match('#^(ropa|dpia|data|persetujuan|reset|ropa-dpia|risiko)(/|$)#', $route->uri(), $cocok)) {
                continue;
            }

            $modul = $cocok[1] === 'risiko' ? 'risiko' : 'ropa-dpia';
            $uri = str_replace('{tab}', 'organisasi', $route->uri());

            foreach ($route->methods() as $method) {
                $this->withSession(['persetujuan' => 'ya', 'persetujuan_risiko' => 'ya', 'ropa' => ['nomor' => 'X']])
                    ->call($method, $uri)
                    ->assertRedirect(route('beranda'))
                    ->assertSessionHas('modul_ditutup', $modul);
                $diuji++;
            }
        }

        $this->assertGreaterThanOrEqual(26, $diuji);
    }

    public function test_beranda_memuat_popup_baru_tanpa_unduhan_offline(): void
    {
        $this->get('/')
            ->assertOk()
            ->assertSeeText('Gunakan tools offline dari BSSN yang bisa diunduh di link https://drive.bssn.go.id/index.php/s/F9sXSJFXXWAkMHH (password: Persandian2026). Khusus untuk Perangkat Daerah Pemprov Bali bisa menggunakan aplikasi PERISAI.')
            ->assertSeeText('Gunakan kertas kerja (xls) dari BSSN yang bisa diunduh di link https://drive.proton.me/urls/3PYP2NR2G8#VvJws7PmbEOX (Password: t3mdLatt3#M@nr!5K&) Khusus untuk Perangkat Daerah Pemprov Bali bisa menggunakan aplikasi PERISAI.')
            ->assertSeeText('MANAJEMEN RISIKO KEAMANAN')
            ->assertSeeText('Penyusunan dokumen register risiko keamanan')
            ->assertDontSee('Perlu bekerja tanpa internet?')
            ->assertDontSee(route('offline.unduh'));
    }

    public function test_modul_lain_tetap_bisa_dibuka(): void
    {
        foreach (['aset', 'insiden', 'pengujian'] as $modul) {
            $this->get("/$modul/persetujuan")->assertOk();
        }
    }
}
