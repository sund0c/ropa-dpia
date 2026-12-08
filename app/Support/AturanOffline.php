<?php

namespace App\Support;

use Illuminate\Contracts\Validation\Rule as RuleContract;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Aturan validasi Laravel → bentuk data sederhana untuk versi offline (dibaca validator JavaScript).
 * Setiap aturan menjadi [nama_aturan, [parameter...]], misalnya ['in', ['draf', 'direviu']].
 * Dengan begitu versi offline memakai aturan yang sama persis dengan aplikasi di server.
 */
class AturanOffline
{
    /** Aturan yang dipahami validator offline. Aturan lain menggagalkan pembuatan file (agar tidak lolos diam-diam). */
    public const DIDUKUNG = [
        'required', 'required_without', 'required_if', 'nullable', 'exclude_unless', 'string', 'array',
        'boolean', 'integer', 'numeric', 'min', 'max', 'between', 'in', 'email', 'regex', 'date_format',
        'after', 'after_or_equal', 'before', 'before_or_equal', 'accepted', 'distinct', 'gt',
    ];

    public static function serialisasi(array $rules): array
    {
        $hasil = [];
        foreach ($rules as $atribut => $daftar) {
            $daftar = is_string($daftar) ? explode('|', $daftar) : (array) $daftar;
            $hasil[$atribut] = array_map(fn($r) => self::satu($atribut, $r), array_values($daftar));
        }
        return $hasil;
    }

    private static function satu(string $atribut, $rule): array
    {
        if ($rule instanceof RuleContract || $rule instanceof ValidationRule || ! is_scalar($rule)) {
            if (! method_exists($rule, '__toString')) {
                throw new \LogicException("Aturan objek pada $atribut tidak dapat dipakai di versi offline.");
            }
        }

        [$nama, $param] = array_pad(explode(':', (string) $rule, 2), 2, null);
        $nama = strtolower($nama);

        if (! in_array($nama, self::DIDUKUNG, true)) {
            throw new \LogicException("Aturan '$nama' pada $atribut belum didukung versi offline.");
        }

        return match (true) {
            $param === null                    => [$nama, []],
            in_array($nama, ['regex'], true)   => [$nama, [$param]],
            in_array($nama, ['in'], true)      => [$nama, str_getcsv($param, ',', '"', '')],
            default                            => [$nama, str_getcsv($param, ',', '"', '')],
        };
    }
}
