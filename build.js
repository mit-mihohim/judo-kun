// template.html の <!--LOGIC--> に logic.js を埋め込んで index.html を作る
const fs = require('fs');
const path = require('path');
const MARK = '<!--LOGIC-->';
const file = name => path.join(__dirname, name);

function build() {
  const template = fs.readFileSync(file('template.html'), 'utf8');
  const logic = fs.readFileSync(file('logic.js'), 'utf8');
  const parts = template.split(MARK);
  if (parts.length !== 2) throw new Error(`template.html に ${MARK} が ちょうど1つ 必要です（いま ${parts.length - 1} 個）`);
  return parts.join(logic);
}

module.exports = { build };
if (require.main === module) {
  fs.writeFileSync(file('index.html'), build());
  console.log('index.html を作りました');
}
