/** Modal asking for the student's name and group before exporting the PDF. Values live only in memory. */
import { es } from '../i18n/es';
import { h } from './dom';

export interface StudentInfo {
  name: string;
  group: string;
}

let remembered: StudentInfo = { name: '', group: '' };

export function askStudentInfo(): Promise<StudentInfo | null> {
  return new Promise((resolve) => {
    const name = h('input', { type: 'text', class: 'text-input', id: 'pdf-name', maxlength: 80, value: remembered.name, autocomplete: 'off' });
    const group = h('input', { type: 'text', class: 'text-input', id: 'pdf-group', maxlength: 30, value: remembered.group, placeholder: es.pdf.groupPlaceholder, autocomplete: 'off' });
    const form = h(
      'form',
      { method: 'dialog', class: 'dialog-form' },
      h('h2', {}, es.pdf.dialogTitle),
      h('label', { class: 'field-label', for: 'pdf-name' }, es.pdf.name),
      name,
      h('label', { class: 'field-label', for: 'pdf-group' }, es.pdf.group),
      group,
      h('p', { class: 'note' }, es.pdf.dialogNote),
      h(
        'div',
        { class: 'dialog-actions' },
        h('button', { class: 'tool', type: 'button', value: 'cancel', onclick: () => dialog.close('cancel') }, es.pdf.cancel),
        h('button', { class: 'tool primary', type: 'submit', value: 'ok' }, es.pdf.confirm),
      ),
    );
    const dialog = h('dialog', { class: 'dialog' }, form);
    dialog.addEventListener('close', () => {
      const ok = dialog.returnValue === 'ok';
      const info = { name: name.value.trim(), group: group.value.trim() };
      dialog.remove();
      if (ok) remembered = info;
      resolve(ok ? info : null);
    });
    document.body.append(dialog);
    dialog.showModal();
    name.focus();
  });
}
