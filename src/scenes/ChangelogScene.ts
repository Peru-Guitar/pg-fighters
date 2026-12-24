import Phaser from 'phaser';
import { COLORS, CSS, GAME_HEIGHT, GAME_WIDTH, SCENES } from '../config';
import { CHANGELOG, markChangelogSeen } from '../data/changelog';
import { Input } from '../systems/Input';
import { footer, goTo, stageBackdrop, text } from '../ui/ui';

const TOP = 200;
const MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
/** '2026-10-17' → '17 OCT 2026'. */
const dayLabel = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
const BOTTOM = GAME_HEIGHT - 110;

/** Versiones agrupadas por serie (1.12.x), la más nueva arriba. */
const bySeries = () => {
  const series = new Map<string, typeof CHANGELOG>();
  for (const e of CHANGELOG) {
    const name = `${e.version.split('.').slice(0, 2).join('.')}.x`;
    series.set(name, [...(series.get(name) ?? []), e]);
  }
  return [...series];
};

/**
 * Novedades: un bloque por serie de versiones, solo la actual abierta.
 * W S (o la rueda) desplaza, A D elige una serie y ENTER (o clic) la abre o cierra.
 */
export class ChangelogScene extends Phaser.Scene {
  private input2!: Input;
  private list!: Phaser.GameObjects.Container;
  private minY = 0;
  private series = bySeries();
  private open = new Set<string>();
  private selected = 0;
  /** Posición de cada encabezado dentro de la lista, para traerlo a la vista. */
  private headerY: number[] = [];

  constructor() {
    super(SCENES.Changelog);
  }

  create() {
    this.cameras.main.fadeIn(250, 11, 10, 14);
    stageBackdrop(this, 0.86);
    this.input2 = new Input(this);
    markChangelogSeen();
    text(this, GAME_WIDTH / 2, 100, 'NOVEDADES', { size: 84, italic: true, weight: '900', color: CSS.lime, origin: [0.5, 0.5] });

    this.open = new Set(this.series.slice(0, 1).map(([name]) => name));
    this.selected = 0;
    this.list = this.add.container(0, TOP);
    const mask = this.make.graphics({}, false).fillRect(0, TOP - 10, GAME_WIDTH, BOTTOM - TOP + 10);
    this.list.setMask(mask.createGeometryMask());
    this.render();

    this.input.on(Phaser.Input.Events.POINTER_WHEEL, (_p: unknown, _o: unknown, _dx: number, dy: number) => this.scroll(-dy));
    footer(this, 'W S  DESPLAZAR      A D  ELEGIR      ENTER  ABRIR      ESC  VOLVER');
  }

  private render() {
    this.list.removeAll(true);
    this.headerY = [];
    const x = GAME_WIDTH / 2 - 560;
    let y = 0;
    this.series.forEach(([name, entries], i) => {
      const isOpen = this.open.has(name);
      const selected = i === this.selected;
      const from = entries[entries.length - 1].date;
      const to = entries[0].date;
      const dates = from === to ? dayLabel(to) : `${dayLabel(from)} – ${dayLabel(to)}`;
      const count = entries.length === 1 ? '1 VERSIÓN' : `${entries.length} VERSIONES`;
      this.headerY[i] = y;

      const title = text(this, x, y + 22, `${isOpen ? '▾' : '▸'}  v${name}`, { size: 34, weight: '900', color: selected ? CSS.lime : CSS.cream, origin: [0, 0.5], spacing: 2 });
      const info = text(this, x + 1120, y + 22, `${dates}   ·   ${count}`, { size: 24, weight: '800', color: CSS.grey, origin: [1, 0.5], spacing: 1 });
      const line = this.add.graphics().fillStyle(selected ? COLORS.lime : COLORS.grey, 0.6).fillRect(x, y + 50, 1120, 2);
      const hit = this.add.zone(x, y, 1120, 52).setOrigin(0).setInteractive({ useHandCursor: true });
      hit.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => {
        // La máscara no recorta los clics: se ignoran los de fuera de la zona visible.
        if (p.y < TOP - 10 || p.y > BOTTOM) return;
        this.selected = i;
        this.toggle();
      });
      this.list.add([title, info, line, hit]);
      y += 70;

      if (!isOpen) return;
      for (const entry of entries) {
        this.list.add(text(this, x + 20, y, `v${entry.version}`, { size: 26, weight: '800', color: CSS.grey, origin: [0, 0.5], spacing: 1 }));
        for (const note of entry.notes) {
          const line = text(this, x + 170, y - 18, `·  ${note}`, { size: 26, font: 'body', color: '#d8d5c8', wrap: 950 });
          this.list.add(line);
          y += Math.max(38, line.height + 4);
        }
        y += 12;
      }
      y += 30;
    });
    this.minY = Math.min(TOP, BOTTOM - y);
    this.list.y = Phaser.Math.Clamp(this.list.y, this.minY, TOP);
  }

  private toggle() {
    const [name] = this.series[this.selected];
    if (!this.open.delete(name)) this.open.add(name);
    // Se redibuja al siguiente tick: no se destruye la zona mientras procesa su propio clic.
    this.time.delayedCall(0, () => this.render());
  }

  private select(step: number) {
    this.selected = Phaser.Math.Wrap(this.selected + step, 0, this.series.length);
    this.render();
    const top = this.list.y + this.headerY[this.selected];
    if (top < TOP) this.scroll(TOP - top);
    else if (top > BOTTOM - 60) this.scroll(BOTTOM - 60 - top);
  }

  private scroll(dy: number) {
    this.list.y = Phaser.Math.Clamp(this.list.y + dy, this.minY, TOP);
  }

  update(_t: number, delta: number) {
    const i = this.input2;
    if (i.isDown('down')) this.scroll(-delta * 0.8);
    if (i.isDown('up')) this.scroll(delta * 0.8);
    if (i.justDown('left')) this.select(-1);
    if (i.justDown('right')) this.select(1);
    if (i.justDown('confirm')) this.toggle();
    if (i.justDown('back')) goTo(this, SCENES.Title, { skipPress: true });
  }
}
