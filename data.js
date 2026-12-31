// Conteúdo do site. cover: a capa na home e nas miniaturas · imgs: o que abre no projeto; a primeira pode ser um vídeo
// focus: para onde a capa se desloca quando é cortada na miniatura (-1 topo, 1 base)
// a: ângulo em volta de quem olha (graus) · y: altura (fração da tela) · s: tamanho · r: distância · tall: o mesmo em telas em pé
const PROJECTS = [
  { id: 'moment', was: ['moment-carrossel', 'moment-habito', 'moment-sessao'], group: 'moment', role: 'All mine', cover: 55, focus: -.75, imgs: [53, 56, 57, 58, 61],
    a: -19, y: -.07, s: .33, r: 1.05, tall: { a: -4, y: -.19, s: .27, r: 1.05 },
    pt: ['Moment', 'App', 'App de respiração que transforma a prática em hábito: sessões guiadas, dias seguidos e a evolução ao longo do ano.'],
    en: ['Moment', 'App', 'Breathwork app that turns practice into a habit: guided sessions, day streaks and progress through the year.'],
    link: ['mmt.club', 'https://mmt.club'] },
  { id: 'greyhound-crew', group: 'greyhound', role: 'All mine', cover: 59, focus: .35, imgs: [54, 60],
    a: 19, y: .02, s: .33, r: 1.15, tall: { a: 4, y: .15, s: .27, r: 1.15 },
    pt: ['Greyhound Crew', 'App', 'App de corrida para iPhone e Apple Watch: percurso em 3D, ritmo, recordes, treino e modelos para compartilhar.'],
    en: ['Greyhound Crew', 'App', 'Running app for iPhone and Apple Watch: 3D route, pace, records, training and share templates.'] },
];
// vídeos: a imagem com este número é o pôster; os arquivos são video/<nome>.<av1|hevc|h264|lite>.mp4
// REELS_4K: hevc em 3840 px, h264 em 2560 e lite em 1920 (sem av1) · SILENT: vídeo sem som, só com o botão de tela cheia
const REELS = { 53: 'moment-reel', 54: 'running-reel', 61: 'mmt-site' }, REEL = 16 / 9;
const REELS_4K = new Set([61]), SILENT = new Set([61]);
const REEL_AT = { 53: .15 }; // segundo em que o vídeo começa ao abrir: no Moment, com o logo já montado
const COVER = 612 / 700, COVERS = new Set([55, 59]);
const ratio = n => COVERS.has(n) ? COVER : REEL; // tudo que abre no projeto é 16:9
// imagens que têm a versão de 3840 px (-l), para Retina e Apple Display
const BIG = new Set([56, 57, 58, 60, 61]);
const ROLE = 'Product Designer'; // função padrão; para mudar em um projeto, use role: '...' nele
const T = {
  pt: { exp: 'Experiência', con: 'Contato', open: 'Informações e contato', close: 'Fechar', up: 'Imagem anterior', dn: 'Próxima imagem', of: 'de', on: 'Ligar o som', off: 'Desligar o som', full: 'Tela cheia', small: 'Sair da tela cheia', live: 'Live site', role: 'Role', about: 'sobre o projeto', tab: 'abre em nova aba', home: 'João Sena, início' },
  en: { exp: 'Work experience', con: 'Contact', open: 'Info and contact', close: 'Close', up: 'Previous image', dn: 'Next image', of: 'of', on: 'Turn sound on', off: 'Turn sound off', full: 'Full screen', small: 'Exit full screen', live: 'Live site', role: 'Role', about: 'about the project', tab: 'opens in a new tab', home: 'João Sena, home' },
};
