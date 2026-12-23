// Collects the Material Symbols used in the design into one small file: npm run icons -w @delica/ui
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const folder = join(dirname(createRequire(import.meta.url).resolve('@material-symbols/svg-400/package.json')), 'outlined');
const names = `accessibility_new add add_a_photo add_circle analytics arrow_back arrow_forward autorenew bakery_dining bar_chart block bookmark_added cake calendar_today call
campaign cancel category check check_circle chevron_left chevron_right close cloud_upload content_paste_go delete download drag_indicator edit edit_note error keyboard_arrow_down flag gavel grid_view group
history home hub info local_shipping location_on lock login logout menu mic more_horiz notifications open_in_new pause payments pending_actions person person_add photo_camera photo_library
play_arrow radio_button_unchecked receipt_long record_voice_over replay reviews save schedule search send settings shield shopping_bag speed star storefront support_agent timer tune
upload verified videocam visibility visibility_off volume_up wifi_off workspace_premium`.split(/\s+/);
const filled = 'check_circle home photo_library receipt_long shopping_bag star verified'.split(' ');

// The sparkle in the design is not in this package any more, so its Material path is kept here.
const extra = [`  auto_awesome: 'M760 -600l50 -110L920 -760l-110 -50L760 -920l-50 110L600 -760l110 50zm0 240l-50 110L600 -200l110 50L760 -40l50 -110L920 -200l-110 -50zm-300 -220L360 -800 260 -580 40 -480l220 100L360 -160l100 -220L680 -480l-220 -100zm-60.4 139.6L360 -353.2l-39.6 -87.2L233.2 -480l87.2 -39.6L360 -606.8l39.6 87.2 86.8 39.6 -86.8 39.6z',`];

const path = (file) => readFileSync(join(folder, `${file}.svg`), 'utf8').match(/ d="([^"]+)"/)[1];
const lines = [...extra, ...names.map((n) => `  ${n}: '${path(n)}',`), ...filled.map((n) => `  ${n}_fill: '${path(`${n}-fill`)}',`)];
writeFileSync(new URL('../src/ui/icon-paths.ts', import.meta.url), `// Made by scripts/build-icons.mjs from Material Symbols (Apache 2.0). Do not edit.\nexport const ICON_PATHS = {\n${lines.join('\n')}\n} as const;\n`);
console.log(`${lines.length} icons written`);
