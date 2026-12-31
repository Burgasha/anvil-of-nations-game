"use strict";
// The texts of the page and of the window for friends, in English and German. What is drawn in the game itself comes from AnvilTongue.cpp.
const Tongue = (() => {
	const German = {
		"Full screen": "Vollbild", "Play with friends": "Mit Freunden spielen", "Close": "Schließen", "Loading…": "Lädt…",
		"The game stopped: {}": "Das Spiel wurde angehalten: {}", "The game stopped. Reload the page to start again. ({})": "Das Spiel wurde angehalten. Lade die Seite neu, um wieder zu spielen. ({})", "Loading failed: {}": "Laden fehlgeschlagen: {}",
		"This browser can't show the game: WebGL 2 is missing. A current Chrome, Edge or Firefox on a computer works.": "Dieser Browser kann das Spiel nicht zeigen: WebGL 2 fehlt. Ein aktueller Chrome, Edge oder Firefox auf einem Computer geht.",
		"1 vs 1": "1 gegen 1", "2 vs 2": "2 gegen 2", "Free for all": "Jeder gegen jeden", "Easy": "Leicht", "Normal": "Normal", "Hard": "Schwer",
		"That isn't an invite or an answer. Copy the whole text.": "Das ist keine Einladung und keine Antwort. Kopiere den ganzen Text.", "A part of that text is missing. Copy the whole text.": "Ein Teil des Textes fehlt. Kopiere den ganzen Text.",
		"The invite could not be made: {}": "Die Einladung konnte nicht erstellt werden: {}", "That is an invite. Here belongs the answer your friend sends back.": "Das ist eine Einladung. Hierher gehört die Antwort deines Freundes.", "That answer belongs to another invite.": "Diese Antwort gehört zu einer anderen Einladung.",
		"Your friend has another version of the game. Both of you should reload the page.": "Ihr habt verschiedene Versionen des Spiels. Ladet beide die Seite neu.", "Your version of the game is another one. Reload the page, both of you.": "Ihr habt verschiedene Versionen des Spiels. Ladet beide die Seite neu.",
		"That answer has been used already.": "Diese Antwort wurde schon benutzt.", "Friend": "Freund", "Your friend": "Dein Freund", " and ": " und ", "Waiting for {} to load the map…": "Warte, bis {} die Karte geladen hat…", "Waiting for {}": "Warte auf {}", "Waiting for the others…": "Warte auf die anderen…",
		"{}'s game took another turn, and goes on without you": "Das Spiel von {} ist abgewichen und läuft ohne dich weiter", "That is an answer. It belongs to whoever sent you the invite.": "Das ist eine Antwort. Sie gehört an den, der dich eingeladen hat.",
		"The connection lost a part of the match. You go on against the computer": "Bei der Verbindung ging ein Teil des Spiels verloren. Du spielst gegen den Computer weiter", "Your game took another turn than your friends'. You go on against the computer": "Dein Spiel ist von dem deiner Freunde abgewichen. Du spielst gegen den Computer weiter",
		"{} has left. You go on against the computer": "{} ist gegangen. Du spielst gegen den Computer weiter", "The connection to {} is lost. You go on against the computer": "Die Verbindung zu {} ist abgebrochen. Du spielst gegen den Computer weiter", "The connection to {} is gone.": "Die Verbindung zu {} ist weg.",
		"That match makes no sense.": "Mit diesem Spiel stimmt etwas nicht.", "Loading the map…": "Karte wird geladen…", "Any nation": "Egal welches Volk", "Copy": "Kopieren", "Copied": "Kopiert", "Your side": "Eure Seite", "Other side": "Andere Seite", "Everyone for themselves": "Jeder für sich", "Opponent": "Gegner", "You": "Du",
		"Tell the others your name first.": "Sag den anderen zuerst deinen Namen.", "Your name": "Dein Name", "You have been invited to a match.": "Du wurdest zu einem Spiel eingeladen.", "Join": "Beitreten", "Host a match": "Spiel eröffnen", "You choose the map and invite up to three friends.": "Du wählst die Karte und lädst bis zu drei Freunde ein.", "Join a friend": "Einem Freund beitreten", "Paste the invite here": "Einladung hier einfügen",
		"Nobody needs an account. The browsers connect straight to each other, so everyone in a match can find out the others' internet address. Play with people you know.": "Niemand braucht ein Konto. Die Browser verbinden sich direkt miteinander, darum kann jeder im Spiel die Internetadresse der anderen herausfinden. Spiel mit Leuten, die du kennst.",
		"Match": "Spiel", "Map": "Karte", "Size": "Größe", "Climate": "Klima", "Computers": "Computer", "Your nation": "Dein Volk", "still in a match": "noch in einem Spiel", "Remove": "Entfernen", "Connecting to {}…": "Verbinde mit {}…", "1. Send this invite to your friend, by chat or mail": "1. Schick deinem Freund diese Einladung, per Chat oder Mail", "Making the invite…": "Einladung wird erstellt…", "Cancel": "Abbrechen",
		"The invite": "Die Einladung", "2. Paste the answer that comes back. Keep this page open": "2. Füg die Antwort ein, die zurückkommt. Lass diese Seite offen", "Paste the answer here": "Antwort hier einfügen", "Connect": "Verbinden", "Nobody yet": "Noch niemand", "A computer": "Ein Computer", "Invite a friend": "Freund einladen",
		"Invite at least one friend.": "Lade mindestens einen Freund ein.", "Still in the last match: {}": "Noch im letzten Spiel: {}", "Start the match": "Spiel starten", "Send this answer back to {}. Keep this page open: you are connected as soon as they paste it.": "Schick diese Antwort zurück an {}. Lass diese Seite offen: Ihr seid verbunden, sobald sie dort eingefügt ist.", "The answer": "Die Antwort", "Reading the invite…": "Einladung wird gelesen…",
		"If nothing happens within a minute after that, one of your networks doesn't allow a direct connection. Another network, such as a phone's hotspot, may help.": "Wenn danach eine Minute lang nichts passiert, erlaubt eines eurer Netze keine direkte Verbindung. Ein anderes Netz hilft vielleicht, etwa der Hotspot eines Handys.",
		"climate: {}": "Klima: {}", "computers: {}": "Computer: {}", "The others are still in a match.": "Die anderen sind noch in einem Spiel.", "{} starts the match.": "{} startet das Spiel.", "Leave the group": "Gruppe verlassen", "This browser can't play with friends. A current Chrome, Edge or Firefox can.": "Dieser Browser kann nicht mit Freunden spielen. Ein aktueller Chrome, Edge oder Firefox kann es."
	};
	const T = {
		running: false,		// from then on the game knows best, since the language can be changed in its menu
		german() {
			if (T.running) return Module._web_german() === 1;
			const asked = /[?&]AnvilLang=([01])/.exec(location.search);
			if (asked) return asked[1] === "1";
			try { const kept = localStorage.getItem("anvil.language"); if (kept !== null) return kept === "1"; } catch (e) {}
			return /^de\b/i.test(navigator.language || "");
		},
		say(text, ...parts) {
			const german = T.german();
			if (german && !Object.hasOwn(German, text)) console.warn("ANVIL: not in German: " + text);
			return (german && Object.hasOwn(German, text) ? German[text] : text).replace(/\{\}/g, () => parts.shift());
		},
		/** What always stands on the page. */
		page() {
			const now = T.german();
			if (T.shown === now) return;
			T.shown = now; document.documentElement.lang = now ? "de" : "en";
			for (const e of document.querySelectorAll("[data-say]")) e.textContent = T.say(e.dataset.say);
		}
	};
	return T;
})();
