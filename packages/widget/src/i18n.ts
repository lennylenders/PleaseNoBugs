/**
 * Every word the widget says, in English.
 *
 * Taken from the board of the app PleaseNoBugs grew out of, where the copy
 * was written for the same two jobs a feedback board has that the rest of an
 * app does not: saying out loud that this is public, and being honest about
 * what "anonymous" does and does not mean. That app's name became `{app}`,
 * the project's own name.
 *
 * The widget ships in English only. A developer can override any string, or
 * put the whole board in their app's language, through the element's
 * `strings` property (see {@link translator}), with `lang` set to that
 * language so dates are written in it too.
 */

const COPY = {
  'board.title': 'Feedback',
  'board.open': 'Feedback',
  'board.close': 'Close',
  'board.back': 'Back',
  'board.top': 'Top',
  'board.new': 'New',
  'board.order': 'Order',
  'board.all': 'All',
  'board.bugs': 'Bugs',
  'board.ideas': 'Ideas',
  'board.reviews': 'Reviews',
  'board.kindBug': 'Bug',
  'board.kindIdea': 'Idea',
  'board.kindReview': 'Review',
  'board.statusOpen': 'Open',
  'board.statusPlanned': 'Planned',
  'board.statusDone': 'Done',
  // A bug is fixed, an idea done: 'done' says which by the kind (doneLabel in PostCard).
  'board.statusFixed': 'Fixed',
  'board.statusFixedOrDone': 'Fixed or done',
  'board.statusFixedAndDone': 'Fixed & done',
  'board.statusDeclined': 'Not doing',
  'board.anon': 'Anonymous',
  'board.byYou': 'You',
  // Named rather than "the owner": a board that answers in the third person
  // reads like a support desk.
  'board.reply': '{app} says',
  'board.upvote': 'I want this too',
  // On a review there is nothing to want: you agree with it, or it helped.
  'board.helpful': 'Helpful',
  'board.stars': '{n} of 5 stars',
  'board.ratingOne': '1 review',
  'board.ratingMany': '{n} reviews',
  'board.emptyTitle': 'Nothing here yet. Tell us what is broken or what you miss.',
  // A read-only board has no way to write, so it does not ask.
  'board.emptyRead': 'Nothing here yet.',
  'board.votes': '{n} votes',
  'board.voteOne': '1 vote',
  'board.emptyFiltered': 'Nothing of that kind yet.',
  'board.write': 'Write feedback',
  'board.loadFailed': 'Could not reach the board.',
  'board.retry': 'Try again',
  'board.page': 'Page {n}',
  'board.signIn': 'Sign in with your wallet',
  // On top of the board where signing in is a step of its own (outside Nimiq
  // Pay: a wallet window opens). Says what signing is not, before it is asked.
  'board.signInTitle': 'Sign in to post and vote',
  'board.signInNote': 'Use your Nimiq wallet. Signing only shows which wallet you are; it can’t move funds.',
  'board.signInButton': 'Sign in with Nimiq',
  // Before the tiles, outside Nimiq Pay, for somebody not signed in yet.
  'board.signInWrite': 'Sign in to share feedback',
  // Reading works anywhere; writing needs a wallet. Said when somebody tries,
  // not up front, so a reader is never told off for reading. General on
  // purpose: on a website it means its own login, in a mini app opened in a
  // plain browser it means Nimiq Pay, and the widget cannot tell which.
  'board.needWallet': 'Sign in with your Nimiq wallet to post and vote.',
  // The button at the foot of the board, where the + used to be.
  'board.sendFeedback': 'Send feedback',
  // Top right, outside Nimiq Pay, before signing in.
  'board.signInShort': 'Sign in',
  // The sheet that rises when somebody not signed in taps Send feedback or a vote.
  'board.signInFeedback': 'Sign in to send feedback',
  'board.signInVote': 'Sign in to vote',
  'board.notNow': 'Not now',
  // The megaphone's dot: there is an update you have not seen.
  'updates.new': 'New updates',

  // ---- Settings, behind your identicon ----
  'settings.title': 'Settings',
  'settings.open': 'Your settings',
  'settings.profile': 'Profile',
  'settings.name': 'Display name',
  'settings.nameNote': 'Leave it empty and others see a short address.',
  'settings.nameOff': 'Not used while you post anonymously.',
  'settings.saved': 'Saved',
  'settings.anon': 'Post anonymously',
  'settings.anonNote': 'Off: others see your identicon and your name. On: no name and no identicon on your posts.',
  'settings.anonOnNote': 'On: no name and no identicon on your posts. Your address is never shown.',
  'settings.hidden': 'Your name and identicon stay hidden',
  'settings.namesOff': 'On this board every post is anonymous.',
  'settings.account': 'Account',
  'settings.logOut': 'Log out',
  'settings.logOutNote': 'Signed in with your Nimiq wallet in this browser. Log out to switch wallets.',
  'settings.logOutTitle': 'Log out?',
  'settings.logOutText': 'You can sign in again any time with your Nimiq wallet.',

  // ---- Once, on somebody's first post ----
  'name.title': 'How should others see you?',
  'name.text': 'Your first post. Pick a name, or skip and others see a short address. You can change it in Settings.',
  'name.save': 'Save and post',
  'name.skip': 'Skip',

  // ---- Choosing what to write ----
  'board.chooseTitle': 'What do you want to share?',
  'board.tileBug': 'Report a bug',
  'board.tileBugNote': 'Something does not work',
  'board.tileIdea': 'Share an idea',
  'board.tileIdeaNote': 'Something you miss',
  'board.tileReview': 'Write a review',
  'board.tileReviewNote': 'What you think of {app}',
  'board.seeBoard': 'See the board',

  // ---- Writing one ----
  'board.composeTitle': 'Your feedback',
  'board.whatKind': 'What is it?',
  // On a bug; an idea and a review each ask their own question.
  'board.placeholder': 'What’s broken?',
  'board.placeholderIdea': 'What’s missing?',
  'board.placeholderReview': 'What do you think of {app}?',
  'board.yourRating': 'Your rating',
  'board.public': 'Everyone using {app} can see this.',
  // Writing a review after an earlier one: only the newest counts. The one
  // before stays on your page, or, anonymous, goes off the board.
  'review.newest': 'Only your newest review counts. Your review from {date} stays on your page.',
  'review.newestAnon': 'Only your newest review counts. Your review from {date} goes off the board.',
  'board.postAnon': 'Post anonymously',
  'board.namePlaceholder': 'Your name',
  // Under the name field: what others see, and that a new name reaches back.
  'board.namedNote':
    'Others see your identicon and this name, never your address. Changing the name changes it on your earlier posts too.',
  // The honest version. Anonymous means the name is not shown, never that the
  // wallet is not known: the daily limit and one vote per wallet both have to
  // ask who.
  'board.anonNote':
    'Anonymous: no name, no identicon. Your address is never shown; the server uses it only to count votes and daily posts.',
  // ---- A screenshot ----
  'board.shotAdd': 'Add screenshot',
  'board.shotRemove': 'Remove screenshot',
  // Said before somebody picks one, because a screenshot of a wallet app is
  // the easiest way to give away a balance without noticing. On a board that
  // shows screenshots, and the one for `screenshots="owners"`. The address
  // line is there because posting anonymously is undone by a picture of it.
  'board.shotNoteBoard': 'Screenshots are public. Hide personal info and wallet addresses.',
  // Ticked under the picture itself, so the yes is about this one.
  'board.shotAgree': 'Checked: everyone may see this.',
  'board.shotNote': 'Only {app} sees it. Hide personal info and wallet addresses.',
  'board.shotFailed': 'That image could not be read. Try another one.',
  'board.shot': 'Screenshot',
  'board.shotOpen': 'Open the screenshot',
  // In the owner's sheet: who sees it now, before what happens to it.
  'board.shotForBoard': 'On the board for everyone.',
  'board.shotForOff': 'Off the board: only you see it.',
  'board.shotForOwners': 'Only you see it: it was sent for your eyes only.',
  'board.shotOff': 'Take the screenshot off the board',
  'board.shotOn': 'Put the screenshot back',
  'board.shotGoes': 'Deleted by itself when you mark this Done or Not doing.',
  'board.shotGone': 'The screenshot could not be loaded.',

  'board.send': 'Post to board',

  // ---- Who sees it: everyone, or only the app (a private post) ----
  // Beside the send button, on a bug or an idea: who will see it.
  'private.everyone': 'Everyone',
  'private.only': 'Only {app}',
  'private.chip': 'Who can see this: {who}. Change',
  'private.sheetTitle': 'Who can see this?',
  'private.sheetNote': 'You can change it until you send.',
  'private.everyoneNote': 'On the board. People using {app} can read it and vote for it.',
  'private.onlyNote': 'Stays off the board. A private conversation with {app}.',
  'private.send': 'Send privately',
  // Under the field once it is private, and under a picture.
  'private.note': 'Private. Only you and {app} see this.',
  'private.shotNote': 'Only {app} sees screenshots.',
  // Offered when the text holds something that looks like it is nobody
  // else's business. One line per thing found.
  'private.nudgeTitle': 'This looks personal',
  'private.nudgeEmail': 'There is an email address in it. Send it only to {app}?',
  'private.nudgePhone': 'There is a phone number in it. Send it only to {app}?',
  'private.nudgeWallet': 'There is a wallet address in it. Send it only to {app}?',
  'private.nudgeNumber': 'There is an order or account number in it. Send it only to {app}?',
  'private.make': 'Make private',
  'private.keep': 'Keep public',
  'private.sent': 'Sent privately to {app}',
  // On the card, for its author and the owners, the only two who see it.
  'private.badge': 'Private',
  'private.seenBy': 'Only you and {who}',
  // Where an owner answers one, and where its author talks about it.
  'private.manageNote': 'Private. Only you and {who} see this. It is not on the board.',
  'private.answerHint': 'Only {who} sees your answer.',
  'private.talkNote': 'Private. Only you and {app} see this conversation.',
  // Under the button only once one post is left: a count from the first post
  // on reads as a quota. Still given {n} and {max}, for a translation that
  // says them.
  'board.left': '1 post left today',
  'board.noneLeft': 'You’ve sent your maximum for today. Come back tomorrow.',
  'board.likeThis': 'Already on the board?',
  'board.likeThisNote': 'Vote instead of sending it again.',
  // Seconding a lookalike instead of writing it again, which closes the form.
  'board.meToo': 'Me too',
  'board.meTooDone': 'Your vote is on it. Thank you.',
  'board.voted': 'Voted',
  // Two ways a post can be refused, because the answer to one is "go again"
  // and the answer to the other is "come back tomorrow".
  'board.failed': 'That did not go through. Try again.',
  // The app runs at an address its developer has not put on the board's list,
  // which is mostly the developer trying it out. The console says how to add it.
  'board.wrongSite': 'This board does not know {site} yet. Its owner can add that address.',
  'board.failedFull': 'Not posted: you’ve sent your maximum for today. Come back tomorrow.',
  // From a server before 0.8.0, which took one review per wallet.
  'board.reviewed': 'You reviewed {app} already. Throw yours away to write a new one.',
  'board.sent': 'Feedback sent!',
  'board.sentNote': 'Thank you. It is on the board now.',
  // On a board that approves posts first: it did arrive, it is just not up yet.
  'board.sentWaiting': 'Thank you. It shows on the board once {app} approved it.',
  'board.waiting': 'Waiting for approval',
  'board.sentBack': 'Back to the board',

  // ---- A person's posts on this board, from their identicon or name ----
  'person.title': 'Posts',
  'person.open': 'Posts by {who}',
  // Under the title in the Nimiq Pay style, over the list in the standard one:
  // only this board, never what the same wallet wrote elsewhere.
  'person.only': 'Only on {app}',
  'person.section': 'Posts on {app}',
  'person.bugOne': '1 bug',
  'person.bugMany': '{n} bugs',
  'person.ideaOne': '1 idea',
  'person.ideaMany': '{n} ideas',
  'person.reviewOne': '1 review',
  'person.reviewMany': '{n} reviews',
  // {when} is "3 months ago", "yesterday", in the board's language.
  'person.since': 'First post {when}',
  'person.none': 'Nothing on the board from them.',
  // A review its author wrote a newer one after: it no longer counts.
  'board.older': 'Older',

  // ---- Throwing your own away ----
  'board.delete': 'Throw away',
  'board.deleteTitle': 'Throw this away?',
  'board.deleteNote': 'It leaves the board for everybody, with its votes.',
  'board.cancel': 'Cancel',

  // ---- Answering one (owners only) ----
  'board.manage': 'Answer this',
  'board.setStatus': 'Where it stands',
  'board.replyLabel': 'Your answer',
  'board.replyPlaceholder': 'Say something back',
  'board.hide': 'Take off the board',
  'board.unhide': 'Put it back',
  'board.hidden': 'Off the board',
  'board.approve': 'Approve: put it on the board',
  'board.unapprove': 'Keep it waiting',
  'board.save': 'Save',
  'board.context': 'Sent with',

  // ---- Where a fix is ----
  // In the owner's sheet, once Done is picked. An idea is built, not fixed.
  'fix.title': 'Fixed in',
  'fix.titleIdea': 'Built in',
  'fix.version': 'Version',
  'fix.versionBad': 'Letters, numbers and dots only, like 1.4.2.',
  'fix.link': 'Link to the fix',
  'fix.linkNote': 'A commit, pull request or release on github.com or gitlab.com.',
  'fix.linkBad': 'That is not a link to a page on github.com or gitlab.com.',
  'fix.who': 'Whoever reported this sees it on their board.',
  // On the card, for everybody.
  'fix.in': 'Fixed in {version}',
  'fix.inIdea': 'Built in {version}',
  // {site} is GitHub or GitLab, whichever the link goes to.
  'fix.view': 'View on {site}',

  // ---- The note for whoever reported it ----
  'news.bug': 'Your bug is fixed',
  'news.idea': 'Your idea is built',
  // The chip beside it: the version it shipped in.
  'news.version': 'v{version}',
  // When more than one is fixed: how many more lie under the newest.
  'news.more': '+{n} more',
  // What a tap on the note does, for screen readers.
  'news.toPost': 'Open your post',
  'news.toUpdates': 'See the updates',

  // ---- The conversation under a post ----
  'talk.title': 'Conversation',
  'talk.open': 'Open the conversation',
  'talk.count': '{n} messages',
  'talk.you': 'You say',
  'talk.who': '{who} says',
  'talk.edited': 'edited',
  'talk.answerLabel': 'Your answer to {app}',
  'talk.placeholder': 'Write your answer…',
  'talk.send': 'Send',
  'talk.edit': 'Edit',
  'talk.remove': 'Remove',
  'talk.save': 'Save',
  'talk.next': '{app} answers next.',
  'talk.closedDone': 'Closed: {app} marked this done.',
  'talk.closedDeclined': 'Closed: {app} is not doing this.',
  // Said when what was on screen is no longer what is on the board.
  'talk.moved': 'Something changed in the meantime. Have a look first.',
  'talk.hide': 'Hide',
  'talk.unhide': 'Put back',
  'talk.label': 'Conversation',
  'talk.writeTo': 'Write to {who}…',
  'talk.changeLast': 'Change your last message',
  'talk.gets': '{who} gets a note on the board.',
  // How an owner's sheet names the author of an anonymous post.
  'talk.author': 'the author',

  // ---- The note for whoever wrote it, once the app answered ----
  'answered.bug': '{app} answered your bug',
  'answered.idea': '{app} answered your idea',
  'answered.review': '{app} answered your review',
  'answered.see': 'See the conversation',

  // ---- For owners: answers waiting ----
  'owner.newAnswer': 'New answer',
  'owner.waitingOne': '1 answer waits for you',
  'owner.waitingMany': '{n} answers wait for you',
  'owner.showThese': 'Show only these',

  // ---- Search and filter ----
  'search.placeholder': 'Search bugs and ideas',
  'search.clear': 'Clear the search',
  'search.countOne': '1 post matches "{q}"',
  'search.count': '{n} posts match "{q}"',
  'search.inThread': 'In the conversation:',
  'filter.button': 'Filter',
  'filter.title': 'Filter',
  'filter.kind': 'Kind',
  'filter.status': 'Status',
  'filter.sort': 'Sort',
  'board.newest': 'Newest',
  'filter.statusNote': 'Reviews have no status, so choosing one hides them.',
  'filter.own': 'Only for you',
  'filter.waiting': 'Waiting on you',
  'filter.mine': 'Only my posts',
  'filter.reset': 'Reset',
  'filter.showOne': 'Show 1 post',
  'filter.show': 'Show {n} posts',
  'filter.on': '{n} filters on',
  'filter.remove': 'Turn off {label}',
  'filter.clearAll': 'Clear all',
  'filter.none': 'Nothing found',
  'filter.noneNote': 'Nothing matches your search and filters. Clear them to look everywhere.',
  'filter.clear': 'Clear search and filters',

  // ---- Updates ----
  'updates.title': 'Updates',
  'updates.empty': 'No updates yet.',
  'updates.emptyOwner': 'No updates yet. Write the first one with +.',
  // On an update the reader had not seen yet.
  'updates.newOne': 'New',
  // The reader's own bug or idea, under "Your bug is fixed" in an open update.
  'updates.yourPost': '“{text}”',
  'updates.write': 'New update',
  'updates.titleLabel': 'Title',
  'updates.titlePlaceholder': 'What changed, in a few words',
  'updates.link': 'Link on GitHub or GitLab',
  'updates.linkNote': 'Only github.com and gitlab.com links: a release, pull request or commit.',
  'updates.textLabel': 'What changed',
  'updates.textPlaceholder': 'A few lines for the people using {app}',
  'updates.fixes': 'What it fixes',
  'updates.fixesNote': 'Open and planned bugs and ideas. Ticked ones go to Done, with this version and link.',
  'updates.fixesNone': 'No open bugs or ideas on the board.',
  'updates.publish': 'Publish update',
  'updates.delete': 'Delete update',
  'updates.deleteTitle': 'Delete this update?',
  'updates.deleteNote': 'It leaves the Updates page. The posts it fixed stay Done.',
  'updates.deleteBtn': 'Delete',

  // ---- When ----
  'time.now': 'just now',
  'time.min': '{n}m ago',
  'time.hour': '{n}h ago',
  'time.day': '{n}d ago',
  // The same, short, on a row of the Nimiq Pay style.
  'time.short.now': 'now',
  'time.short.min': '{n}m',
  'time.short.hour': '{n}h',
  'time.short.day': '{n}d',

  // ---- The Nimiq Pay style's own words ----
  // Under the board's title while there is no rating to show.
  'pay.boardSub': 'Bugs and ideas for {app}',
  // The same before the board has said what the app is called.
  'pay.boardSubPlain': 'Bugs and ideas',
  'pay.search': 'Search feedback',
  'pay.emptyTitle': 'No feedback yet',
  'pay.emptyText': 'Be the first to tell {app} what is broken or what you would like to see.',
  'pay.failedTitle': 'Could not reach the board',
  'pay.failedText': 'Check your connection and try again.',
  // An owner's tag on a post whose author answered and the app has not since.
  'pay.waits': 'Waits for you',
  // The signed-out face in the bar at the foot: tapping it signs in.
  'pay.signIn': 'Sign in',
  // Under search while you type: how many posts match.
  'pay.countOne': '1 post',
  'pay.count': '{n} posts',
  // The filter sheet's quiet line, and the group with "Only my posts".
  'pay.filterSub': 'Show only what you need',
  'pay.filterYours': 'Yours',
  // Search and filters found nothing.
  'pay.noneText': 'Nothing matches your search and filters.',
  // A post's own page: its title for its author, their name in the
  // conversation, the box to write back in, and who answers next.
  'pay.yourBug': 'Your bug',
  'pay.yourIdea': 'Your idea',
  'pay.yourReview': 'Your review',
  'pay.you': 'You',
  'pay.writeBack': 'Write back once',
  'pay.next': 'You wrote back. {app} answers next.',
  'pay.notYet': '{app} has not answered yet.',
  // The quiet way out of "Throw this away?".
  'pay.keep': 'Keep it',
  // Signing in: the sheet's title before posting, the line under both
  // titles, the two lines under the identicons, and what a wallet is.
  'pay.signInPost': 'Sign in to post',
  'pay.signInSub': 'To post or vote, sign in first.',
  'pay.walletSigns': 'Your Nimiq wallet signs you in.',
  'pay.noPassword': 'No email, no password.',
  'pay.whatWallet': 'What is a Nimiq wallet?',
  'pay.whatWalletText':
    'A Nimiq wallet is your own account on Nimiq. Signing in only shows which wallet you are: it can’t move your funds.',
  // Writing a post: the question under each kind's title, the empty field,
  // and the button, which says what it does.
  'pay.askBug': 'What went wrong, and where?',
  'pay.askIdea': 'What would make it better?',
  'pay.askReview': 'How do you like {app}?',
  'pay.placeholderBug': 'Describe what happened',
  'pay.placeholderIdea': 'Describe your idea',
  'pay.placeholderReview': 'A few words about {app}',
  'pay.postBug': 'Post bug',
  'pay.postIdea': 'Post idea',
  'pay.postReview': 'Post review',
  // Who sees it, beside the button; the calm note when the text looks
  // personal; and the line under the button once it is private.
  'pay.whoSees': 'Who sees it',
  'pay.nudge': 'This looks personal. Should only {app} see it? Tap Everyone to change it.',
  'pay.privateLine': 'Only {app} sees this post and its conversation.',
  // Once, on the first post: how others see you. Short enough for one line on a small phone.
  'pay.nameTitle': 'Your name',
  'pay.nameSub': 'Others see this. Change it in Settings.',
  // The line under Settings.
  'pay.settingsSub': 'How others see you',
  'pay.anonNote': 'Others see a grey hexagon instead of your name.',
  // After sending: on the board now, or once the app approved it.
  'pay.sent': 'Feedback sent',
  'pay.sentText': 'It is on the board now. You get a note when {app} answers.',
  'pay.sentWaiting': 'Sent, waiting for approval',
  'pay.sentWaitingText': '{app} checks new posts first. Yours shows up on the board once it is approved.',
  'pay.sentBack': 'Back to the board in a moment',
  // After you posted: the fixed notes and the Updates page.
  'pay.fixedBug': 'Your bug is fixed in {version}',
  'pay.fixedIdea': 'Your idea is built in {version}',
  'pay.fixedBugs': '{n} of your bugs are fixed',
  'pay.fixedIdeas': '{n} of your ideas are built',
  'pay.fixedSee': 'Tap to see them in Updates.',
  'pay.updatesSub': 'What changed in {app}',
  'pay.updatesSubPlain': 'What changed',
  'pay.updatesNone': 'No updates yet',
  'pay.updatesEmpty': '{app} writes here what changed, and which bugs and ideas it fixed.',
  'pay.updatesEmptyOwner': 'Write the first one with New update.',
  'pay.version': 'Version {version}',
  'pay.bugFixed': '1 bug fixed',
  'pay.bugsFixed': '{n} bugs fixed',
  'pay.ideaBuilt': '1 idea built',
  'pay.ideasBuilt': '{n} ideas built',
  'pay.writeSub': 'Tell everyone what changed',
  'pay.fixes': 'What does it fix?',
  'pay.fixesNote': 'Ticked posts move to Fixed with this version and link.',
  // Settings.
  'pay.logOutNote': 'Sign in again with your wallet any time.',
  'pay.logOutSub': 'You can sign in again any time.',
  'pay.staySignedIn': 'Stay signed in',
  'pay.inNimiqPay': 'Signed in with your Nimiq Pay wallet.',
  // The developer's side: answering a post.
  'pay.whoseBug': "{who}'s bug",
  'pay.whoseIdea': "{who}'s idea",
  'pay.whoseReview': "{who}'s review",
  'pay.privateTalk': 'Only you and {app} see this post and its conversation.',
  'pay.waitingOne': '1 person waits for your answer',
  'pay.waitingMany': '{n} people wait for your answer',
  'pay.waitingSub': 'Their posts say Waits for you.',
  'pay.privateAnswer': 'Only you and {who} see this post and your answer.',
  'pay.sentWith': 'Sent with {what}',
  'pay.status': 'Status',
  'pay.fix': 'Fix',
  'pay.fixVersion': 'Version, like 1.4.2',
  'pay.fixLink': 'Link to the fix on GitHub or GitLab',
  'pay.approve': 'Put it on the board',
  'pay.approveNote': 'It waits for your approval. Nobody else sees it yet.',
  'pay.authorGets': 'Whoever wrote it gets a note on the board.',
  'pay.takeOff': 'Take it off the board',
  'pay.putBack': 'Put it back on the board',
} satisfies Record<string, string>;

export type CopyKey = keyof typeof COPY;
export type Strings = Partial<Record<CopyKey, string>>;
export type Translate = (key: CopyKey, vars?: Record<string, string | number>) => string;

/**
 * A `t()` with the developer's overrides on top of the English.
 *
 * Overrides win, then English, so a developer translating into French may
 * translate half the keys and still never show a hole.
 *
 * @example
 * const t = translator({ 'board.title': 'Ideeënbus', 'board.reply': '{app} zegt' });
 * t('board.title')                    // → 'Ideeënbus'
 * t('board.reply', { app: 'My app' }) // → 'My app zegt'
 */
export function translator(strings: Strings = {}): Translate {
  return (key, vars) => {
    let text: string = strings[key] ?? COPY[key];
    if (vars) for (const [k, v] of Object.entries(vars)) text = text.split(`{${k}}`).join(String(v));
    return text;
  };
}
