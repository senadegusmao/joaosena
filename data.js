// Conteúdo do site. A primeira imagem de cada projeto é a que aparece na home.
// a: ângulo em volta de quem olha (graus) · y: altura (fração da tela) · s: tamanho · r: distância
const PROJECTS = [
  { id: 'moment-habito', group: 'moment', imgs: [18, 12, 13, 14], a: -59.5, y: .22, s: .19, r: 1.2,
    pt: ['Moment Hábito', 'App', 'Dias seguidos, calendário do mês, dias ativos no ano e histórico das práticas do app de respiração.'],
    en: ['Moment Habit', 'App', 'Day streaks, monthly calendar, active days of the year and practice history in the breathwork app.'],
    link: ['mmt.club', 'https://mmt.club'] },
  { id: 'co-site', group: 'co', imgs: [3, 0, 11], a: -42.5, y: -.19, s: .29, r: 1.45,
    pt: ['Co* Site', 'Site', 'Site do Co*, assistente de IA que resolve tarefas do dia a dia, e a construção do símbolo.'],
    en: ['Co* Site', 'Website', 'Website for Co*, an AI assistant that gets everyday things done, and how its symbol was built.'] },
  { id: 'avenue', group: 'avenue', imgs: [24, 23, 22, 27, 25, 26, 28, 29], a: -25, y: .21, s: .185, r: 1.1,
    pt: ['Avenue', 'Site', 'Site da Avenue, conta internacional e investimentos: página inicial, menu, câmbio, carteira e cartão.'],
    en: ['Avenue', 'Website', 'Website for Avenue, international account and investments: home, menu, exchange, portfolio and card.'],
    link: ['avenue.us', 'https://avenue.us/'] },
  { id: 'poster', group: 'poster', role: 'Graphic Designer', imgs: [37, 36, 35, 38], a: -9.5, y: -.27, s: .13, r: 1.9,
    pt: ['Pôster', 'Gráfico', 'Série de pôsteres em preto e branco: das curvas em linha ao volume com grão e à peça emoldurada.'],
    en: ['Poster', 'Graphic', 'Black and white poster series: from line curves to grainy volume and the framed piece.'] },
  { id: 'jacobs', group: 'jacobs', imgs: [34, 30, 31, 32, 33], a: 7.5, y: .235, s: .24, r: 1.6,
    pt: ['Jacobs', 'Site', 'Site da Jacobs com painel editável, conteúdo salvo em favoritos e versão mobile.'],
    en: ['Jacobs', 'Website', 'Website for Jacobs with an editable dashboard, content saved to favorites and a mobile version.'] },
  { id: 'co-compras', group: 'co', imgs: [5, 6, 10, 7, 9], a: 23, y: -.2, s: .17, r: 1.05,
    pt: ['Co* Compras', 'App', 'Busca por câmera, acompanhamento da entrega e os ícones de captura do assistente.'],
    en: ['Co* Shopping', 'App', 'Camera search, delivery tracking and the assistant’s capture icons.'] },
  { id: 'moment-sessao', group: 'moment', imgs: [19, 17, 16, 15, 20, 21], a: 41, y: .2, s: .19, r: 1.3,
    pt: ['Moment Sessão', 'App', 'A sessão de respiração: preparo, guia em linha, pausa e o ajuste de cada fase do ciclo.'],
    en: ['Moment Session', 'App', 'The breathing session: getting ready, the line guide, pause and tuning each phase of the cycle.'],
    link: ['mmt.club', 'https://mmt.club'] },
  { id: 'co-assistente', group: 'co', imgs: [4, 2, 1, 8], a: 58, y: -.22, s: .18, r: 1.5,
    pt: ['Co* Assistente', 'App', 'Conversas que viram cartões de ação: voos, agenda, convites e playlists.'],
    en: ['Co* Assistant', 'App', 'Conversations that turn into action cards: flights, calendar, invitations and playlists.'] },
  { id: 'moment-carrossel', group: 'moment', imgs: [53, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52], a: 75.5, y: .215, s: .25, r: 1.25,
    pt: ['Moment Carrossel', 'Instagram', 'Filme do Moment e o case visual em 14 lâminas 4:5 para o Instagram: telas, componentes e micro-interações do app.'],
    en: ['Moment Carousel', 'Instagram', 'The Moment film and its visual case in 14 slides, 4:5, for Instagram: the app’s screens, components and micro-interactions.'],
    link: ['mmt.club', 'https://mmt.club'] },
  { id: 'greyhound-crew', group: 'greyhound', imgs: [54], a: 93, y: -.2, s: .25, r: 1.4,
    pt: ['Greyhound Crew', 'App', 'Filme do app de corrida para iPhone e Apple Watch: percurso em 3D, ritmo, recordes, treino e modelos para compartilhar.'],
    en: ['Greyhound Crew', 'App', 'Film for the running app for iPhone and Apple Watch: 3D route, pace, records, training and share templates.'] },
];
// vídeos: a imagem com este número é o pôster; os arquivos são video/<nome>.<av1|hevc|h264|lite>.mp4
// um vídeo é sempre a primeira imagem do projeto
const REELS = { 53: 'moment-reel', 54: 'running-reel' }, REEL = 16 / 9;
const PORTRAIT = 1025 / 1173, WIDE = 1454 / 817, FEED = 4 / 5; // FEED: lâminas de Instagram, a partir da imagem 39
const ratio = n => REELS[n] ? REEL : n >= 39 ? FEED : WIDE_SET.has(n) ? WIDE : PORTRAIT;
const WIDE_SET = new Set([0, 3, 8, 11, 12, 17, 22, 25, 26, 28, 29, 30, 31, 32, 34, 35, 36]);
// imagens que têm a versão de 2800 px (-l)
const BIG = new Set([...WIDE_SET, 23, 24, 27, 33, 37, 38]);
const ROLE = 'Product Designer'; // função padrão; para mudar em um projeto, use role: '...' nele
const T = {
  pt: { exp: 'Experiência', con: 'Contato', open: 'Informações e contato', close: 'Fechar', up: 'Imagem anterior', dn: 'Próxima imagem', of: 'de', on: 'Ligar o som', off: 'Desligar o som', full: 'Tela cheia', small: 'Sair da tela cheia', live: 'Live site', role: 'Role', about: 'sobre o projeto', tab: 'abre em nova aba', home: 'João Sena, início' },
  en: { exp: 'Work experience', con: 'Contact', open: 'Info and contact', close: 'Close', up: 'Previous image', dn: 'Next image', of: 'of', on: 'Turn sound on', off: 'Turn sound off', full: 'Full screen', small: 'Exit full screen', live: 'Live site', role: 'Role', about: 'about the project', tab: 'opens in a new tab', home: 'João Sena, home' },
};
