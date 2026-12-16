package edition

import "strings"

// commonList are the words that tell nothing of an event, lower case and without accents. A
// shorter word than minLetters needs no entry, nor does the plural of an entry. The name of a
// person, a brand or the subject of one day never enters it: it would hide the events it belongs to.
var commonList = strings.Fields(strings.Join([]string{
	// French.
	`alors apres aucun aujourd aujourdhui aussi autre avant avec avoir cela celle celui cette
	chez comme comment contre dans deja depuis deux dont donc elle elles encore entre etaient
	etait etre faire fait faut jusqu jusque leur lors lorsqu lorsque mais meme moins notre
	nous nouveau nouvel nouvelle pendant peut plus pour pourquoi presqu presque puisqu puisque
	quand quel quelle quelqu quelque quoi sans selon sera sont sous tous tout toute tres trois
	vers veut vont votre vous`,
	// English.
	`about after again against also amid back because been before being between both could does
	down during each first from have here into just last like make many more most only other
	over said says should some still than that their them then there these they this those
	three through under until were what when where which while will with without would your
	aren couldn didn doesn hadn hasn haven shouldn wasn weren wouldn`,
	// Days, months and durations.
	`lundi mardi mercredi jeudi vendredi samedi dimanche monday tuesday wednesday thursday
	friday saturday sunday janvier fevrier mars avril juin juillet aout septembre octobre
	novembre decembre january february march april june july august september october november
	december annee jour today week year`,
	// The news: its formats, its places in general terms, its usual actors and amounts.
	`direct video etat europe europeen europeenne france francais francaise monde mondial
	mondiale national nationale pays unis countries country union world accord campagne
	gouvernement government guerre minister ministre people personne plan politique president
	presidente presidentiel presidentielle sommet billion dollar euro milliard million`,
	// The tech watch.
	`agent code developer developpeur open source`,
}, " "))

// commonWords is commonList in the singular: the words of a title are looked up in that form.
var commonWords = func() map[string]bool {
	set := map[string]bool{}
	for _, word := range commonList {
		set[singular(word)] = true
	}
	return set
}()

// singular returns word without its plural ending: « accords », « nouveaux », or the irregular
// « mondiaux ». The result need not be a word: both sides of a comparison go through it.
func singular(word string) string {
	if stem, plural := strings.CutSuffix(word, "aux"); plural && !strings.HasSuffix(stem, "e") {
		return stem + "al"
	}
	if strings.HasSuffix(word, "s") || strings.HasSuffix(word, "x") {
		return word[:len(word)-1]
	}
	return word
}
