import React from 'react';

export default function CustomSelect({ id, label, value, onChange, options, placeholder = 'All' }) {
  return (
    <label className="field-group" htmlFor={id}>
      <span className="field-label">{label}</span>
      <select
        id={id}
        className="field-select"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{placeholder}</option>
        {options.map((opt) => {
          const val = typeof opt === 'string' ? opt : opt.value;
          const lbl = typeof opt === 'string' ? opt : opt.label;
          return (
            <option key={val} value={val}>
              {lbl}
            </option>
          );
        })}
      </select>
    </label>
  );
}
