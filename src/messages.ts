// Los textos del panel y de la barra en los idiomas de Orca. TypeScript exige que cada idioma los tenga todos.
import { choose } from './panel/locale.ts'

const en = {
  partial: 'Orca returned only part of the list; there may be more.',
  loading: 'Loading the loose ends',
  inactive: 'No activity',
  dismiss: 'Stop reminding me until it has activity again',
  dismissOne: 'Stop reminding me about {name}',
  readFailed: 'Could not read the loose ends',
  actionFailed: 'Could not complete the action. {error}',
  emptyTitle: 'No loose ends',
  emptyText: 'Workspaces that go a day or more without activity show up here.',
  one: '1 loose end',
  many: '{count} loose ends',
  idle: 'No activity:',
  more: 'and {count} more',
  openOldest: 'Click: open the oldest.',
  opened: 'Opened {name}'
}
type Messages = typeof en

const es: Messages = {
  partial: 'Orca entregó solo una parte de la lista; puede haber más.',
  loading: 'Cargando los temas sin cerrar',
  inactive: 'Sin actividad',
  dismiss: 'Dejar de avisar hasta que vuelva a tener actividad',
  dismissOne: 'Dejar de avisar por {name}',
  readFailed: 'No se pudieron leer los temas sin cerrar',
  actionFailed: 'No se pudo completar la acción. {error}',
  emptyTitle: 'Nada sin cerrar',
  emptyText: 'Aquí aparecen los espacios que llevan un día o más sin actividad.',
  one: '1 sin cerrar',
  many: '{count} sin cerrar',
  idle: 'Sin actividad:',
  more: 'y {count} más',
  openOldest: 'Clic: abrir el más antiguo.',
  opened: 'Abierto {name}'
}

const zh: Messages = {
  partial: 'Orca 只返回了部分列表，可能还有更多。',
  loading: '正在加载未收尾事项',
  inactive: '无活动',
  dismiss: '在再次有活动之前不再提醒',
  dismissOne: '不再提醒 {name}',
  readFailed: '无法读取未收尾事项',
  actionFailed: '无法完成操作。{error}',
  emptyTitle: '没有未收尾事项',
  emptyText: '一天或更久没有活动的工作区会显示在这里。',
  one: '1 项未收尾',
  many: '{count} 项未收尾',
  idle: '无活动：',
  more: '还有 {count} 项',
  openOldest: '点击：打开最久的一项。',
  opened: '已打开 {name}'
}

const zhHant: Messages = {
  partial: 'Orca 只傳回了部分清單，可能還有更多。',
  loading: '正在載入未收尾事項',
  inactive: '無活動',
  dismiss: '在再次有活動之前不再提醒',
  dismissOne: '不再提醒 {name}',
  readFailed: '無法讀取未收尾事項',
  actionFailed: '無法完成操作。{error}',
  emptyTitle: '沒有未收尾事項',
  emptyText: '一天或更久沒有活動的工作區會顯示在這裡。',
  one: '1 項未收尾',
  many: '{count} 項未收尾',
  idle: '無活動：',
  more: '還有 {count} 項',
  openOldest: '點按：開啟最久的一項。',
  opened: '已開啟 {name}'
}

const ja: Messages = {
  partial: 'Orca から一覧の一部だけが返されました。ほかにもある可能性があります。',
  loading: 'やり残しを読み込み中',
  inactive: '動きなし',
  dismiss: '次に動きがあるまで通知しない',
  dismissOne: '{name} を通知しない',
  readFailed: 'やり残しを読み込めませんでした',
  actionFailed: '操作を完了できませんでした。{error}',
  emptyTitle: 'やり残しはありません',
  emptyText: '1 日以上動きのないワークスペースがここに表示されます。',
  one: 'やり残し 1 件',
  many: 'やり残し {count} 件',
  idle: '動きなし：',
  more: 'ほか {count} 件',
  openOldest: 'クリック：最も古いものを開く。',
  opened: '{name} を開きました'
}

const ko: Messages = {
  partial: 'Orca가 목록의 일부만 반환했습니다. 더 있을 수 있습니다.',
  loading: '마무리되지 않은 작업을 불러오는 중',
  inactive: '활동 없음',
  dismiss: '다시 활동이 있을 때까지 알리지 않기',
  dismissOne: '{name} 알림 중지',
  readFailed: '마무리되지 않은 작업을 읽을 수 없습니다',
  actionFailed: '작업을 완료할 수 없습니다. {error}',
  emptyTitle: '미마무리 작업 없음',
  emptyText: '하루 이상 활동이 없는 워크스페이스가 여기에 표시됩니다.',
  one: '미마무리 1개',
  many: '미마무리 {count}개',
  idle: '활동 없음:',
  more: '외 {count}개',
  openOldest: '클릭: 가장 오래된 항목 열기.',
  opened: '{name} 열림'
}

const pt: Messages = {
  partial: 'O Orca devolveu só uma parte da lista; pode haver mais.',
  loading: 'Carregando as pontas soltas',
  inactive: 'Sem atividade',
  dismiss: 'Parar de avisar até voltar a ter atividade',
  dismissOne: 'Parar de avisar sobre {name}',
  readFailed: 'Não foi possível ler as pontas soltas',
  actionFailed: 'Não foi possível concluir a ação. {error}',
  emptyTitle: 'Nenhuma ponta solta',
  emptyText: 'Aqui aparecem os espaços de trabalho que estão há um dia ou mais sem atividade.',
  one: '1 ponta solta',
  many: '{count} pontas soltas',
  idle: 'Sem atividade:',
  more: 'e mais {count}',
  openOldest: 'Clique: abrir a mais antiga.',
  opened: '{name} aberto'
}

const fr: Messages = {
  partial: "Orca n'a renvoyé qu'une partie de la liste ; il peut y en avoir d'autres.",
  loading: 'Chargement des sujets en suspens',
  inactive: 'Sans activité',
  dismiss: "Ne plus me le rappeler jusqu'à une nouvelle activité",
  dismissOne: 'Ne plus me rappeler {name}',
  readFailed: 'Impossible de lire les sujets en suspens',
  actionFailed: "Impossible de terminer l'action. {error}",
  emptyTitle: 'Rien en suspens',
  emptyText: 'Les espaces de travail sans activité depuis un jour ou plus apparaissent ici.',
  one: '1 en suspens',
  many: '{count} en suspens',
  idle: 'Sans activité :',
  more: 'et {count} de plus',
  openOldest: 'Clic : ouvrir le plus ancien.',
  opened: '{name} ouvert'
}

const de: Messages = {
  partial: 'Orca hat nur einen Teil der Liste geliefert; es kann weitere geben.',
  loading: 'Offene Enden werden geladen',
  inactive: 'Keine Aktivität',
  dismiss: 'Nicht mehr erinnern, bis es wieder Aktivität gibt',
  dismissOne: 'Nicht mehr an {name} erinnern',
  readFailed: 'Die offenen Enden konnten nicht gelesen werden',
  actionFailed: 'Die Aktion konnte nicht abgeschlossen werden. {error}',
  emptyTitle: 'Keine offenen Enden',
  emptyText: 'Hier erscheinen Arbeitsbereiche, die seit mindestens einem Tag keine Aktivität haben.',
  one: '1 offenes Ende',
  many: '{count} offene Enden',
  idle: 'Keine Aktivität:',
  more: 'und {count} weitere',
  openOldest: 'Klick: das älteste öffnen.',
  opened: '{name} geöffnet'
}

const ru: Messages = {
  partial: 'Orca вернула только часть списка; возможно, есть ещё.',
  loading: 'Загрузка незавершённого',
  inactive: 'Нет активности',
  dismiss: 'Не напоминать, пока снова не появится активность',
  dismissOne: 'Не напоминать о {name}',
  readFailed: 'Не удалось прочитать незавершённое',
  actionFailed: 'Не удалось выполнить действие. {error}',
  emptyTitle: 'Незавершённого нет',
  emptyText: 'Здесь появляются рабочие пространства без активности день и дольше.',
  one: 'Не завершено: 1',
  many: 'Не завершено: {count}',
  idle: 'Нет активности:',
  more: 'и ещё {count}',
  openOldest: 'Щелчок: открыть самое старое.',
  opened: 'Открыто: {name}'
}

const tr: Messages = {
  partial: 'Orca listenin yalnızca bir kısmını döndürdü; daha fazlası olabilir.',
  loading: 'Yarım kalanlar yükleniyor',
  inactive: 'Etkinlik yok',
  dismiss: 'Yeniden etkinlik olana kadar hatırlatmayı durdur',
  dismissOne: '{name} için hatırlatmayı durdur',
  readFailed: 'Yarım kalanlar okunamadı',
  actionFailed: 'İşlem tamamlanamadı. {error}',
  emptyTitle: 'Yarım kalan yok',
  emptyText: 'Bir gün veya daha uzun süredir etkinlik olmayan çalışma alanları burada görünür.',
  one: '1 yarım kalan',
  many: '{count} yarım kalan',
  idle: 'Etkinlik yok:',
  more: 've {count} tane daha',
  openOldest: 'Tıkla: en eskisini aç.',
  opened: '{name} açıldı'
}

export const LANGUAGES = { en, es, zh, 'zh-Hant': zhHant, ja, ko, pt, fr, de, ru, tr }

export const messagesFor = (locale: string): Messages => LANGUAGES[choose(locale, LANGUAGES)]
