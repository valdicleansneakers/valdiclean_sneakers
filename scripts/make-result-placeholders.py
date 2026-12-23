# Genera imágenes de ejemplo (SVG) para "Últimos resultados".
# Reemplázalas por fotos reales con el mismo nombre, o súbelas desde el Panel del dueño.
import random, os
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'resultados')

def shoe(upper, sole, accent, dirty, mud=0, yellow=False, gap=False, texture=None, seed=1):
    r = random.Random(seed)
    bg = '#E9EEF3' if dirty else '#F3FAFD'
    sole_c = '#D8C38A' if (dirty and yellow) else sole
    s = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450" width="600" height="450">',
         f'<rect width="600" height="450" fill="{bg}"/>',
         '<g transform="translate(42 30) scale(.86)">',
         '<ellipse cx="300" cy="372" rx="240" ry="20" fill="#0D3B66" opacity=".12"/>',
         '<defs><clipPath id="u"><path d="M70 330 C70 260 100 205 160 185 L320 135 C350 125 370 110 388 86 L420 66 C440 56 458 62 462 84 C478 150 520 185 590 200 L590 330 Z"/></clipPath></defs>',
         f'<path d="M70 330 C70 260 100 205 160 185 L320 135 C350 125 370 110 388 86 L420 66 C440 56 458 62 462 84 C478 150 520 185 590 200 L590 330 Z" fill="{upper}" stroke="#0D3B66" stroke-opacity=".55" stroke-width="3"/>']
    if texture == 'knit':
        s.append('<g clip-path="url(#u)" stroke="#ffffff" stroke-opacity=".35" stroke-width="3">' +
                 ''.join(f'<line x1="{x}" y1="60" x2="{x-120}" y2="340"/>' for x in range(80, 760, 16)) + '</g>')
    if texture == 'canvas':
        s.append('<g clip-path="url(#u)" stroke="#ffffff" stroke-opacity=".08" stroke-width="2">' +
                 ''.join(f'<line x1="60" y1="{y}" x2="600" y2="{y}"/>' for y in range(60, 340, 7)) + '</g>')
    # detalles: cordones y swoosh genérico
    s.append(f'<g stroke="{accent}" stroke-width="9" stroke-linecap="round"><line x1="402" y1="112" x2="440" y2="170"/><line x1="375" y1="132" x2="412" y2="190"/><line x1="346" y1="150" x2="382" y2="206"/></g>')
    s.append(f'<path d="M150 285 C260 270 400 280 560 292" stroke="{accent}" stroke-width="14" stroke-linecap="round" fill="none" opacity=".85"/>')
    # suela (con despegue opcional)
    if gap:
        s.append(f'<path d="M64 338 L300 338 L300 352 L64 352 Z" fill="{sole_c}" stroke="#0D3B66" stroke-width="3"/>')
        s.append(f'<path d="M300 338 L596 330 L598 362 L300 372 Z" fill="{sole_c}" stroke="#0D3B66" stroke-width="3" transform="rotate(5 300 345)"/>')
        s.append('<path d="M300 334 L470 336" stroke="#0D3B66" stroke-width="2" stroke-dasharray="6 5"/>')
    else:
        s.append(f'<path d="M60 330 L596 330 L598 356 C598 366 588 372 576 372 L84 372 C68 372 58 362 58 348 Z" fill="{sole_c}" stroke="#0D3B66" stroke-width="3"/>')
    if dirty:
        s.append('<g clip-path="url(#u)" opacity=".55">')  # manchas
        for _ in range(16):
            s.append(f'<ellipse cx="{r.randint(90,580)}" cy="{r.randint(120,330)}" rx="{r.randint(10,38)}" ry="{r.randint(6,20)}" fill="#6B5A44" opacity="{r.uniform(.25,.6):.2f}"/>')
        s.append('</g>')
        for _ in range(mud):
            x = r.randint(70, 580)
            s.append(f'<ellipse cx="{x}" cy="{r.randint(300,365)}" rx="{r.randint(18,46)}" ry="{r.randint(10,22)}" fill="#5A4026" opacity=".85"/>')
        s.append('</g>')  # fin zapatilla
        s.append('<rect width="600" height="450" fill="#7A6A50" opacity=".10"/>')
    else:
        s.append('</g>')  # fin zapatilla
        for (x, y, k) in [(120, 120, 1), (520, 110, .7), (560, 250, .8)]:
            s.append(f'<path transform="translate({x} {y}) scale({k})" d="M0 -18 L5 -5 L18 0 L5 5 L0 18 L-5 5 L-18 0 L-5 -5 Z" fill="#29B6D6"/>')
    s.append('</svg>')
    return '\n'.join(s)

cases = [
    dict(upper='#F7F7F5', sole='#FFFFFF', accent='#E2E5E9', yellow=True, seed=3),             # cuero blanco
    dict(upper='#8FA0B5', sole='#F1F3F5', accent='#1B6EC2', mud=9, texture='knit', seed=5),    # malla
    dict(upper='#B07A4A', sole='#E9DCC8', accent='#8E5E35', mud=2, seed=8),                    # gamuza
    dict(upper='#22262B', sole='#F4F1EA', accent='#F4F1EA', gap=True, texture='canvas', seed=11),  # lona
]
for i, c in enumerate(cases, 1):
    for dirty, tag in [(True, 'antes'), (False, 'despues')]:
        kw = dict(c); kw['dirty'] = dirty
        if not dirty: kw['gap'] = False; kw['mud'] = 0
        open(os.path.join(OUT, f'caso-{i}-{tag}.svg'), 'w').write(shoe(**kw))
print('ok')
