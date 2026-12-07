{{-- Keterangan jenis data (kombinasi / spesifik lainnya); nama isian dari RopaController::KETERANGAN_JENIS --}}
@php $field = \App\Http\Controllers\RopaController::KETERANGAN_JENIS[$jenis]; @endphp
<label class="field" data-ket-for="{{ $jenis }}" style="margin:.2rem 0 .6rem 1.6rem" @if (! $aktif) hidden @endif>
    <span>{{ $ketJenis[$jenis][0] }}</span>
    <textarea name="{{ $field }}" rows="2" maxlength="2000" placeholder="{{ $ketJenis[$jenis][1] }}">{{ $pick($field, '') }}</textarea>
    @error($field) <small class="error">{{ $message }}</small> @enderror
</label>
