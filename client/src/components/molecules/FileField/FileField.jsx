import { useLayoutEffect, useRef } from 'react';
import { formatMegabytes } from '../../../utils/validation.js';
import FormField from '../FormField/index.js';

/**
 * File picker with label, hint, error, and the chosen file's name and size.
 * The demo only reads name/type/size; uploading is a backend concern.
 */
export default function FileField({ id, label, accept, file, hint, error, disabled, onChange }) {
  const inputRef = useRef(null);

  // The browser keeps the picked file after the form is reset, and picking the same file again
  // then fires no change event. A layout effect empties it in the same update as `file`.
  useLayoutEffect(() => {
    if (!file && inputRef.current) inputRef.current.value = '';
  }, [file]);

  return (
    <FormField
      id={id}
      label={label}
      hint={hint}
      error={error}
      extra={
        <p className="field__hint" aria-live="polite">
          {file ? `Đã chọn: ${file.name} · ${formatMegabytes(file.size)}` : 'Chưa chọn tệp'}
        </p>
      }
    >
      {(props) => (
        <input
          {...props}
          ref={inputRef}
          type="file"
          accept={accept}
          disabled={disabled}
          onChange={(event) => onChange(event.target.files?.[0] ?? null)}
        />
      )}
    </FormField>
  );
}
