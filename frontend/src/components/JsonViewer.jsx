import React from 'react';

export default function JsonViewer({ data }) {
  return (
    <pre className="json-viewer">
      <code>{typeof data === 'string' ? data : JSON.stringify(data, null, 2)}</code>
    </pre>
  );
}
