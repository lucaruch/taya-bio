export function monthAt(month: string, offset: number) {
  const [year, numericMonth] = month.split('-').map(Number);
  return new Date(Date.UTC(year!,numericMonth! - 1 + offset,1)).toISOString().slice(0,7);
}
export function monthGrid(month: string) {
  const first = new Date(month + '-01T12:00:00Z');
  const leading = (first.getUTCDay() + 6) % 7;
  const length = new Date(monthAt(month,1) + '-01T00:00:00Z').getTime() - first.getTime();
  return Array.from({length:leading + Math.ceil(length / 86400000)},(_,index)=>index < leading ? null :
    month + '-' + String(index - leading + 1).padStart(2,'0'));
}
export function appointmentCalendar(input: { label: string; brand: string; start: string; end: string; reference: string }) {
  const escape = (value: string) => value.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,character=>'\\'+character);
  const stamp = (value: string) => value.replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Tap+//Taya//EN','BEGIN:VEVENT','UID:' + input.reference + '@tapmais.com.br',
    'DTSTAMP:' + stamp(new Date().toISOString()),'DTSTART:' + stamp(input.start),'DTEND:' + stamp(input.end),
    'SUMMARY:' + escape(input.brand + ' · ' + input.label),'END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
