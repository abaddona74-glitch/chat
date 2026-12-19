import React, { useState, useEffect, useRef, useMemo } from "react";
import { SearchNormal1, CloseCircle } from "iconsax-react";

export interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  onClose: () => void;
}

interface EmojiCategory {
  id: string;
  name: string;
  icon: string;
  emojis: { char: string; name: string }[];
}

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: "smileys",
    name: "Kulgichlar va hissiyotlar",
    icon: "😀",
    emojis: [
      { char: "😀", name: "grinning face smile happy" },
      { char: "😃", name: "grinning face with big eyes happy" },
      { char: "😄", name: "grinning face with smiling eyes joy" },
      { char: "😁", name: "beaming face with smiling eyes" },
      { char: "😆", name: "grinning squinting face laugh" },
      { char: "😅", name: "sweat smile relief" },
      { char: "🤣", name: "rofl rolling on the floor laughing" },
      { char: "😂", name: "joy tears of joy funny laugh" },
      { char: "🙂", name: "slightly smiling face" },
      { char: "🙃", name: "upside down face silly" },
      { char: "😉", name: "winking face flirt" },
      { char: "😊", name: "blush smiling face warmth" },
      { char: "😇", name: "innocent angel halo" },
      { char: "🥰", name: "smiling face with hearts love in love" },
      { char: "😍", name: "heart eyes love crush" },
      { char: "🤩", name: "star struck excited" },
      { char: "😘", name: "face blowing a kiss kiss love" },
      { char: "😗", name: "kissing face" },
      { char: "😚", name: "kissing face with closed eyes" },
      { char: "😙", name: "kissing face with smiling eyes" },
      { char: "😋", name: "yum delicious tongue food" },
      { char: "😛", name: "face with tongue playful" },
      { char: "😜", name: "winking face with tongue joke crazy" },
      { char: "🤪", name: "zany face wacky goofy" },
      { char: "😝", name: "squinting face with tongue" },
      { char: "🤑", name: "money mouth face rich dollars" },
      { char: "🤗", name: "hugging face hug warmth" },
      { char: "🤭", name: "face with hand over mouth oops" },
      { char: "🤫", name: "shushing face quiet silence hush" },
      { char: "🤔", name: "thinking face consider wonder" },
      { char: "🤐", name: "zipper mouth face secret" },
      { char: "🤨", name: "face with raised eyebrow skeptical" },
      { char: "😐", name: "neutral face meh" },
      { char: "😑", name: "expressionless face unamused" },
      { char: "😶", name: "face without mouth silent" },
      { char: "😏", name: "smirking face smug flirt" },
      { char: "😒", name: "unamused face unhappy bored" },
      { char: "🙄", name: "face with rolling eyes eye roll" },
      { char: "😬", name: "grimacing face awkward tense" },
      { char: "🤥", name: "lying face pinocchio" },
      { char: "😌", name: "relieved face peaceful" },
      { char: "😔", name: "pensive face sad sorrow" },
      { char: "😪", name: "sleepy face tear tired" },
      { char: "🤤", name: "drooling face hungry" },
      { char: "😴", name: "sleeping face zzz goodnight" },
      { char: "😷", name: "face with medical mask sick covid" },
      { char: "🤒", name: "face with thermometer fever sick" },
      { char: "🤕", name: "face with head bandage hurt" },
      { char: "🤢", name: "nauseated face sick gross" },
      { char: "🤮", name: "face vomiting throw up" },
      { char: "🤧", name: "sneezing face sick tissue" },
      { char: "🥵", name: "hot face sweating fever sun" },
      { char: "🥶", name: "cold face freezing frost ice" },
      { char: "🥴", name: "woozy face dizzy drunk" },
      { char: "😵", name: "knocked out face dizzy shocked" },
      { char: "🤯", name: "exploding head mind blown wow" },
      { char: "🤠", name: "cowboy hat face yeehaw" },
      { char: "🥳", name: "partying face celebration birthday" },
      { char: "😎", name: "smiling face with sunglasses cool" },
      { char: "🤓", name: "nerd face smart glasses" },
      { char: "🧐", name: "face with monocle detective classy" },
      { char: "😕", name: "confused face puzzled" },
      { char: "😟", name: "worried face concerned" },
      { char: "🙁", name: "slightly frowning face sad" },
      { char: "😮", name: "face with open mouth surprised" },
      { char: "😯", name: "hushed face stunned" },
      { char: "😲", name: "astonished face shocked omg" },
      { char: "😳", name: "flushed face blush embarrassed" },
      { char: "🥺", name: "pleading face puppy eyes please" },
      { char: "😦", name: "frowning face with open mouth" },
      { char: "😧", name: "anguished face troubled" },
      { char: "😨", name: "fearful face scared frightened" },
      { char: "😰", name: "anxious face with sweat nervous" },
      { char: "😥", name: "sad but relieved face phew" },
      { char: "😢", name: "crying face tear sad" },
      { char: "😭", name: "loudly crying face sob bawl" },
      { char: "😱", name: "face screaming in fear scream shocked" },
      { char: "😖", name: "confounded face distressed" },
      { char: "😣", name: "persevering face struggling" },
      { char: "😞", name: "disappointed face letdown" },
      { char: "😓", name: "downcast face with sweat stress" },
      { char: "😩", name: "weary face tired exasperated" },
      { char: "😫", name: "tired face exhausted" },
      { char: "🥱", name: "yawning face sleepy" },
      { char: "😤", name: "face with steam from nose angry victory" },
      { char: "😡", name: "enraged face mad red" },
      { char: "😠", name: "angry face mad" },
      { char: "🤬", name: "face with symbols on mouth swearing cursing" },
      { char: "😈", name: "smiling face with horns devil evil" },
      { char: "👿", name: "angry face with horns demon" },
      { char: "💀", name: "skull dead skeleton" },
      { char: "☠️", name: "skull and crossbones danger poison pirate" },
      { char: "💩", name: "pile of poo poop funny" },
      { char: "🤡", name: "clown face circus joke" },
      { char: "👹", name: "ogre japanese monster" },
      { char: "👺", name: "goblin red mask" },
      { char: "👻", name: "ghost spooky boo halloween" },
      { char: "👽", name: "alien extraterrestrial ufo" },
      { char: "👾", name: "alien monster 8bit retro game" },
      { char: "🤖", name: "robot face bot technology" },
      { char: "😺", name: "grinning cat smile" },
      { char: "😸", name: "grinning cat with smiling eyes" },
      { char: "😹", name: "cat with tears of joy laugh" },
      { char: "😻", name: "smiling cat with heart eyes love" },
      { char: "😼", name: "cat with wry smile smug" },
      { char: "😽", name: "kissing cat" },
      { char: "🙀", name: "weary cat scream shocked" },
      { char: "😿", name: "crying cat sad" },
      { char: "😾", name: "pouting cat angry" },
    ],
  },
  {
    id: "people",
    name: "Odamlar va imo-ishoralar",
    icon: "👋",
    emojis: [
      { char: "👋", name: "waving hand wave hello goodbye" },
      { char: "🤚", name: "raised back of hand" },
      { char: "🖐", name: "hand with fingers splayed 5" },
      { char: "✋", name: "raised hand stop high five" },
      { char: "🖖", name: "vulcan salute star trek" },
      { char: "👌", name: "ok hand okay perfect fine" },
      { char: "🤌", name: "pinched fingers italian what do you want" },
      { char: "🤏", name: "pinching hand tiny small little bit" },
      { char: "✌️", name: "victory hand peace two v" },
      { char: "🤞", name: "crossed fingers luck hope wish" },
      { char: "🤟", name: "love you gesture ily" },
      { char: "🤘", name: "sign of the horns rock on metal" },
      { char: "🤙", name: "call me hand phone shaka" },
      { char: "👈", name: "backhand index pointing left point" },
      { char: "👉", name: "backhand index pointing right point" },
      { char: "👆", name: "backhand index pointing up look up" },
      { char: "🖕", name: "middle finger insult" },
      { char: "👇", name: "backhand index pointing down look down" },
      { char: "☝️", name: "index pointing up attention note one" },
      { char: "👍", name: "thumbs up like yes approve ok good" },
      { char: "👎", name: "thumbs down dislike no bad" },
      { char: "✊", name: "raised fist solidarity power" },
      { char: "👊", name: "oncoming fist bro fist punch hit" },
      { char: "🤛", name: "left facing fist bump" },
      { char: "🤜", name: "right facing fist bump" },
      { char: "👏", name: "clapping hands applause bravo praise" },
      { char: "🙌", name: "raising hands celebration hooray praise" },
      { char: "👐", name: "open hands hug embrace" },
      { char: "🤲", name: "palms up together pray duaa" },
      { char: "🤝", name: "handshake deal agreement meeting" },
      { char: "🙏", name: "folded hands pray thank you please namaste" },
      { char: "✍️", name: "writing hand write pen notes" },
      { char: "💅", name: "nail polish manicure sassy fabulous" },
      { char: "🤳", name: "selfie camera phone photo" },
      { char: "💪", name: "flexed biceps muscle strong power workout" },
      { char: "🦾", name: "mechanical arm prosthetic cyborg" },
      { char: "🦿", name: "mechanical leg prosthetic" },
      { char: "🦵", name: "leg kick foot limb" },
      { char: "🦶", name: "foot toes step" },
      { char: "👂", name: "ear listen hear sound" },
      { char: "🦻", name: "ear with hearing aid" },
      { char: "👃", name: "nose smell sniff" },
      { char: "🧠", name: "brain intellect smart thinking" },
      { char: "🫀", name: "anatomical heart organ cardio" },
      { char: "🫁", name: "lungs breathe respiratory" },
      { char: "🦷", name: "tooth dentist smile bite" },
      { char: "🦴", name: "bone skeleton dog" },
      { char: "👀", name: "eyes see look gaze watch" },
      { char: "👁", name: "eye vision look watch" },
      { char: "👅", name: "tongue taste lick" },
      { char: "👄", name: "mouth lips kiss talk" },
      { char: "🫦", name: "biting lip flirt nervous" },
      { char: "👶", name: "baby infant child cute" },
      { char: "🧒", name: "child kid" },
      { char: "👦", name: "boy young male" },
      { char: "👧", name: "girl young female" },
      { char: "🧑", name: "person adult human" },
      { char: "👱", name: "person blond hair" },
      { char: "👨", name: "man male guy gentleman" },
      { char: "🧔", name: "person beard bearded" },
      { char: "👩", name: "woman female lady" },
      { char: "🧓", name: "older person senior elderly" },
      { char: "👴", name: "old man grandpa senior" },
      { char: "👵", name: "old woman grandma senior" },
      { char: "🙍", name: "person frowning displeased" },
      { char: "🙎", name: "person pouting upset" },
      { char: "🙅", name: "person gesturing no stop forbidden" },
      { char: "🙆", name: "person gesturing ok okay yes" },
      { char: "💁", name: "person tipping hand information sassy" },
      { char: "🙋", name: "person raising hand question answer" },
      { char: "🧏", name: "deaf person hearing" },
      { char: "🙇", name: "person bowing apology respect" },
      { char: "🤦", name: "person facepalming doh disbelief" },
      { char: "🤷", name: "person shrugging idk whatever doubt" },
      { char: "👮", name: "police officer cop law" },
      { char: "🕵️", name: "detective spy secret agent" },
      { char: "💂", name: "guard sentry protection" },
      { char: "🥷", name: "ninja assassin martial arts" },
      { char: "👷", name: "construction worker builder helmet" },
      { char: "🤴", name: "prince royal crown" },
      { char: "👸", name: "princess royal crown tiara" },
      { char: "👳", name: "person wearing turban" },
      { char: "👲", name: "person with skullcap" },
      { char: "🧕", name: "woman with headscarf hijab" },
      { char: "🤵", name: "person in tuxedo groom suit formal" },
      { char: "👰", name: "person with veil bride wedding" },
      { char: "🤰", name: "pregnant woman expecting maternity" },
      { char: "🫄", name: "pregnant person" },
      { char: "🤱", name: "breast feeding nursing mother" },
      { char: "👩‍🍼", name: "woman feeding baby" },
      { char: "🧑‍🍼", name: "person feeding baby" },
      { char: "🦸", name: "superhero hero cape power" },
      { char: "🦹", name: "supervillain villain evil" },
      { char: "🧙", name: "mage wizard magic witch" },
      { char: "🧚", name: "fairy magic wings fantasy" },
      { char: "🧛", name: "vampire dracula fangs blood" },
      { char: "🧜", name: "merperson mermaid sea fantasy" },
      { char: "🧝", name: "elf fantasy magic ears" },
      { char: "🧞", name: "genie lamp magic wish" },
      { char: "🧟", name: "zombie undead apocalypse" },
      { char: "💆", name: "person getting massage relax" },
      { char: "💇", name: "person getting haircut style salon" },
      { char: "🚶", name: "person walking walk pedestrian" },
      { char: "🧍", name: "person standing stand" },
      { char: "🧎", name: "person kneeling kneel" },
      { char: "🏃", name: "person running run athlete marathon" },
      { char: "💃", name: "woman dancing dance party dress" },
      { char: "🕺", name: "man dancing dance party disco" },
      { char: "🕴", name: "person in suit levitating float" },
      { char: "👯", name: "people with bunny ears party dance" },
      { char: "🧖", name: "person in steamy room sauna spa" },
      { char: "🧗", name: "person climbing mountain rock sport" },
      { char: "🤺", name: "person fencing sword sport" },
      { char: "🏇", name: "horse racing jockey sport" },
      { char: "⛷", name: "skier ski snow winter" },
      { char: "🏂", name: "snowboarder snow winter sport" },
      { char: "🏌", name: "person golfing golf sport" },
      { char: "🏄", name: "person surfing surf waves ocean" },
      { char: "🚣", name: "person rowing boat row water" },
      { char: "🏊", name: "person swimming swim pool water" },
      { char: "⛹", name: "person bouncing ball basketball" },
      { char: "🏋", name: "person lifting weights gym gymbro" },
      { char: "🚴", name: "person biking bicycle bike cycling" },
      { char: "🚵", name: "person mountain biking mountain bike" },
      { char: "🤸", name: "person cartwheeling gymnastics tumble" },
      { char: "🤼", name: "people wrestling wrestling sport" },
      { char: "🤽", name: "person playing water polo" },
      { char: "🤾", name: "person playing handball sport" },
      { char: "🤹", name: "person juggling juggle circus skill" },
      { char: "🧘", name: "person in lotus position yoga meditate zen" },
      { char: "🛀", name: "person taking bath bath relax" },
      { char: "🛌", name: "person in bed sleep rest tired" },
      { char: "👥", name: "busts in silhouette group members users" },
      { char: "🫂", name: "people hugging hug comfort friends" },
    ],
  },
  {
    id: "animals",
    name: "Hayvonlar va tabiat",
    icon: "🐶",
    emojis: [
      { char: "🐶", name: "dog face puppy pet animal bark" },
      { char: "🐱", name: "cat face kitten pet animal meow" },
      { char: "🐭", name: "mouse face rat rodent" },
      { char: "🐹", name: "hamster pet rodent cute" },
      { char: "🐰", name: "rabbit face bunny easter" },
      { char: "🦊", name: "fox animal clever orange" },
      { char: "🐻", name: "bear face grizzly brown" },
      { char: "🐼", name: "panda face bear bamboo china" },
      { char: "🐨", name: "koala bear australia cute" },
      { char: "🐯", name: "tiger face wild cat stripes" },
      { char: "🦁", name: "lion king of jungle mane" },
      { char: "🐮", name: "cow face moo dairy milk" },
      { char: "🐷", name: "pig face oink pork farm" },
      { char: "🐽", name: "pig nose snout" },
      { char: "🐸", name: "frog face toad ribbit green" },
      { char: "🐵", name: "monkey face primate ape" },
      { char: "🙈", name: "see no evil monkey blind see" },
      { char: "🙉", name: "hear no evil monkey deaf hear" },
      { char: "🙊", name: "speak no evil monkey mute speak" },
      { char: "🐒", name: "monkey banana animal" },
      { char: "🐔", name: "chicken cluck hen farm" },
      { char: "🐧", name: "penguin cold antarctica bird" },
      { char: "🐦", name: "bird tweet fly chirp" },
      { char: "🐤", name: "baby chick yellow cute" },
      { char: "🐣", name: "hatching chick egg born" },
      { char: "🐥", name: "front facing baby chick" },
      { char: "🦆", name: "duck quack bird lake" },
      { char: "🦅", name: "eagle bird raptor prey freedom" },
      { char: "🦉", name: "owl night bird wise" },
      { char: "🦇", name: "bat night flying vampire" },
      { char: "🐺", name: "wolf face howl wild pack" },
      { char: "🐗", name: "boar wild pig tusks" },
      { char: "🐴", name: "horse face stallion pony" },
      { char: "🦄", name: "unicorn magic fantasy horn rainbow" },
      { char: "🐝", name: "honeybee bee honey buzz" },
      { char: "🪱", name: "worm earthworm soil" },
      { char: "🐛", name: "bug caterpillar insect" },
      { char: "🦋", name: "butterfly insect wings beauty" },
      { char: "🐌", name: "snail slow shell garden" },
      { char: "🐞", name: "lady beetle ladybug insect spots" },
      { char: "🐜", name: "ant insect colony small" },
      { char: "🦟", name: "mosquito insect bite itch" },
      { char: "🦗", name: "cricket grasshopper insect sound" },
      { char: "🕷", name: "spider arachnid web eight legs" },
      { char: "🕸", name: "spider web cobweb trap" },
      { char: "🦂", name: "scorpion sting venom desert" },
      { char: "🐢", name: "turtle slow shell reptile" },
      { char: "🐍", name: "snake serpent reptile hiss slither" },
      { char: "🦎", name: "lizard gecko reptile" },
      { char: "🦖", name: "t-rex tyrannosaurus dinosaur fossil" },
      { char: "🦕", name: "sauropod dinosaur fossil dino" },
      { char: "🐙", name: "octopus tentacles ocean marine sea" },
      { char: "🦑", name: "squid calamari sea ocean" },
      { char: "🦐", name: "shrimp seafood prawn crustacean" },
      { char: "🦞", name: "lobster seafood claws red" },
      { char: "🦀", name: "crab seafood claws beach" },
      { char: "🐡", name: "blowfish pufferfish fish ocean" },
      { char: "🐠", name: "tropical fish aquarium coral" },
      { char: "🐟", name: "fish swimming seafood catch" },
      { char: "🐬", name: "dolphin sea ocean intelligent" },
      { char: "🐳", name: "spouting whale blowhole ocean sea" },
      { char: "🐋", name: "whale marine mammal large sea" },
      { char: "🦈", name: "shark predator ocean jaws fin" },
      { char: "🐊", name: "crocodile alligator reptile swamp" },
      { char: "🐆", name: "leopard cheetah spotted fast" },
      { char: "🦓", name: "zebra safari stripes africa" },
      { char: "🦍", name: "gorilla ape primate silverback" },
      { char: "🦧", name: "orangutan ape primate orange" },
      { char: "🐘", name: "elephant trunk tusks large safari" },
      { char: "🦛", name: "hippopotamus hippo water safari" },
      { char: "🦏", name: "rhinoceros rhino horn safari" },
      { char: "🐪", name: "camel one hump desert travel" },
      { char: "🐫", name: "two hump camel desert bactrian" },
      { char: "🦒", name: "giraffe tall spots safari neck" },
      { char: "🦘", name: "kangaroo australia hop marsupial" },
      { char: "🐈", name: "cat pet feline" },
      { char: "🐕", name: "dog pet canine" },
      { char: "🐩", name: "poodle dog pet curly" },
      { char: "🕊", name: "dove peace bird white olive branch" },
      { char: "🐇", name: "rabbit bunny animal pet" },
      { char: "🦝", name: "raccoon bandit mask trash panda" },
      { char: "🦨", name: "skunk smell stripe" },
      { char: "🦡", name: "badger fierce animal" },
      { char: "🦫", name: "beaver dam wood teeth" },
      { char: "🦦", name: "otter cute water playful" },
      { char: "🦥", name: "sloth slow lazy chill" },
      { char: "🐁", name: "mouse rodent squeak" },
      { char: "🐀", name: "rat rodent subway sewer" },
      { char: "🐿", name: "chipmunk squirrel acorn nuts" },
      { char: "🦔", name: "hedgehog spines quill sonic" },
      { char: "🌲", name: "evergreen tree pine forest nature" },
      { char: "🌳", name: "deciduous tree oak leaves green" },
      { char: "🌴", name: "palm tree tropical beach summer vacation" },
      { char: "🌵", name: "cactus desert succulent spikes" },
      { char: "🌾", name: "sheaf of rice grain agriculture crop" },
      { char: "🌿", name: "herb plant leaf green seasoning" },
      { char: "☘️", name: "shamrock saint patrick ireland three leaf" },
      { char: "🍀", name: "four leaf clover lucky good luck" },
      { char: "🍁", name: "maple leaf canada autumn fall red" },
      { char: "🍂", name: "fallen leaf autumn fall leaves" },
      { char: "🍃", name: "leaf fluttering in wind breeze nature" },
      { char: "🍄", name: "mushroom fungus toadstool mario" },
      { char: "🌸", name: "cherry blossom flower sakura pink spring" },
      { char: "🌺", name: "hibiscus flower tropical hawaii pink" },
      { char: "🌻", name: "sunflower flower yellow sun seeds" },
      { char: "🌹", name: "rose flower red romance love valentine" },
      { char: "🌷", name: "tulip flower spring netherlands" },
      { char: "🌼", name: "blossom yellow flower daisy" },
      { char: "💐", name: "bouquet flowers gift romantic celebrate" },
      { char: "🪷", name: "lotus flower water lily spiritual" },
      { char: "🌞", name: "sun with face bright sunny day" },
      { char: "🌝", name: "full moon with face" },
      { char: "🌛", name: "first quarter moon face" },
      { char: "🌜", name: "last quarter moon face" },
      { char: "🌚", name: "new moon face dark" },
      { char: "🌕", name: "full moon night celestial" },
      { char: "🌙", name: "crescent moon night sleep ramadan" },
      { char: "💫", name: "dizzy star spark swirl" },
      { char: "⭐️", name: "star favorite rating gold" },
      { char: "🌟", name: "glowing star shine bright sparkle" },
      { char: "✨", name: "sparkles sparkle shiny magical clean" },
      { char: "⚡️", name: "high voltage lightning bolt power electric storm" },
      { char: "☄️", name: "comet space asteroid fireball" },
      { char: "💥", name: "collision boom explosion blast impact" },
      { char: "🔥", name: "fire flame lit hot trend burn" },
      { char: "🌪", name: "tornado twister storm wind weather" },
      { char: "🌈", name: "rainbow colors pride sky rain weather" },
      { char: "☀️", name: "sun sunny weather warm bright summer" },
      { char: "🌤", name: "sun behind small cloud weather" },
      { char: "⛅️", name: "sun behind cloud partly cloudy" },
      { char: "🌥", name: "sun behind large cloud" },
      { char: "☁️", name: "cloud weather overcast sky" },
      { char: "🌦", name: "sun behind rain cloud shower" },
      { char: "🌧", name: "cloud with rain rainy weather drops" },
      { char: "⛈", name: "cloud with lightning and rain thunderstorm" },
      { char: "🌩", name: "cloud with lightning storm" },
      { char: "🌨", name: "cloud with snow snowy winter cold" },
      { char: "❄️", name: "snowflake snow cold winter ice frost" },
      { char: "☃️", name: "snowman snow winter cold frozen" },
      { char: "🌬", name: "wind face blowing breeze winter" },
      { char: "💨", name: "dashing away fast speed run puff" },
      { char: "💧", name: "droplet water drop sweat teardrop" },
      { char: "💦", name: "sweat droplets splash water workout" },
      { char: "🫧", name: "bubbles soap clean float water" },
      { char: "☔️", name: "umbrella with rain drops rain rainy" },
      { char: "🌊", name: "water wave ocean tsunami surf sea" },
    ],
  },
  {
    id: "food",
    name: "Taom va ichimliklar",
    icon: "🍎",
    emojis: [
      { char: "🍏", name: "green apple fruit granny smith" },
      { char: "🍎", name: "red apple fruit school healthy" },
      { char: "🍐", name: "pear fruit green sweet" },
      { char: "🍊", name: "tangerine orange citrus fruit vitamin c" },
      { char: "🍋", name: "lemon citrus sour yellow fruit" },
      { char: "🍌", name: "banana fruit monkey yellow potassium" },
      { char: "🍉", name: "watermelon fruit summer melon slice" },
      { char: "🍇", name: "grapes fruit wine vineyard purple" },
      { char: "🍓", name: "strawberry berry fruit sweet red" },
      { char: "🫐", name: "blueberries berry fruit antioxidant" },
      { char: "🍈", name: "melon honeydew cantaloupe fruit" },
      { char: "🍒", name: "cherries cherry fruit pair red" },
      { char: "🍑", name: "peach fruit butt sweet fuzzy" },
      { char: "🥭", name: "mango tropical fruit sweet yellow" },
      { char: "🍍", name: "pineapple fruit tropical sweet yellow" },
      { char: "🥥", name: "coconut tropical palm milk fruit" },
      { char: "🥝", name: "kiwi fruit green seeds" },
      { char: "🍅", name: "tomato vegetable red salad fruit" },
      { char: "🍆", name: "eggplant aubergine vegetable purple" },
      { char: "🥑", name: "avocado guacamole healthy toast" },
      { char: "🥦", name: "broccoli vegetable greens tree healthy" },
      { char: "🥬", name: "leafy green lettuce salad cabbage" },
      { char: "🥒", name: "cucumber pickle salad vegetable" },
      { char: "🌶", name: "hot pepper chili spicy seasoning heat" },
      { char: "🫑", name: "bell pepper paprika capsicum" },
      { char: "🌽", name: "ear of corn popcorn yellow maize" },
      { char: "🥕", name: "carrot vegetable orange rabbit healthy" },
      { char: "🫒", name: "olive oil martini mediterranean" },
      { char: "🧄", name: "garlic cooking vampire spice" },
      { char: "🧅", name: "onion cooking tears vegetable" },
      { char: "🥔", name: "potato spud fries vegetable food" },
      { char: "🍠", name: "roasted sweet potato yam" },
      { char: "🥐", name: "croissant french pastry bakery breakfast" },
      { char: "🥯", name: "bagel bakery breakfast bread" },
      { char: "🍞", name: "bread loaf toast bakery carbohydrate" },
      { char: "🥖", name: "baguette bread french bakery loaf" },
      { char: "🥨", name: "pretzel bakery salty snack german" },
      { char: "🧀", name: "cheese wedge swiss cheddar dairy" },
      { char: "🥚", name: "egg breakfast shell protein" },
      { char: "🍳", name: "cooking egg fry skillet breakfast" },
      { char: "🧈", name: "butter dairy spread toast" },
      { char: "🥞", name: "pancakes breakfast syrup stack" },
      { char: "🧇", name: "waffle breakfast belgian syrup" },
      { char: "🥓", name: "bacon breakfast pork meat crispy" },
      { char: "🥩", name: "cut of meat steak beef butcher" },
      { char: "🍗", name: "poultry leg chicken drumstick meat turkey" },
      { char: "🍖", name: "meat on bone bbq cartoon" },
      { char: "🌭", name: "hot dog sausage frankfurter bun" },
      { char: "🍔", name: "hamburger burger fast food cheeseburger" },
      { char: "🍟", name: "french fries fries fast food potato" },
      { char: "🍕", name: "pizza slice cheese pepperoni italian" },
      { char: "🫓", name: "flatbread naan pita lavash" },
      { char: "🥪", name: "sandwich lunch sub bread deli" },
      { char: "🥙", name: "stuffed flatbread kebab doner shawarma" },
      { char: "🧆", name: "falafel middle eastern chickpea" },
      { char: "🌮", name: "taco mexican street food shells" },
      { char: "🌯", name: "burrito mexican wrap wrap" },
      { char: "🥗", name: "green salad healthy bowl vegan" },
      { char: "🥘", name: "shallow pan of food paella stew" },
      { char: "🥫", name: "canned food soup tomato tin" },
      { char: "🍝", name: "spaghetti pasta noodles italian dinner" },
      { char: "🍜", name: "steaming bowl ramen noodles soup pho" },
      { char: "🍲", name: "pot of food soup stew dinner" },
      { char: "🍛", name: "curry rice indian japanese spicy" },
      { char: "🍣", name: "sushi raw fish japanese nigiri" },
      { char: "🍱", name: "bento box japanese lunch meal" },
      { char: "🥟", name: "dumpling dim sum gyoza pierogi manti" },
      { char: "🍤", name: "fried shrimp tempura seafood" },
      { char: "🍙", name: "rice ball onigiri japanese seaweed" },
      { char: "🍚", name: "cooked rice bowl white grains" },
      { char: "🍘", name: "rice cracker senbei snack" },
      { char: "🍥", name: "fish cake with swirl narutomaki" },
      { char: "🥠", name: "fortune cookie prophetic chinese" },
      { char: "🥮", name: "moon cake mid autumn festival" },
      { char: "🍡", name: "dango skewer sweet dessert japanese" },
      { char: "🍧", name: "shaved ice kakigori dessert summer" },
      { char: "🍨", name: "ice cream bowl dessert sweet dairy" },
      { char: "🍦", name: "soft ice cream cone dessert dairy swirl" },
      { char: "🥧", name: "pie dessert pastry apple bake" },
      { char: "🧁", name: "cupcake frosting pastry dessert sweet" },
      { char: "🍰", name: "shortcake slice dessert strawberry sweet" },
      { char: "🎂", name: "birthday cake celebration candles party" },
      { char: "🍮", name: "custard pudding flan caramel dessert" },
      { char: "🍭", name: "lollipop candy sweet sugar sucker" },
      { char: "🍬", name: "candy sweet treat wrapper" },
      { char: "🍫", name: "chocolate bar sweet cocoa candy" },
      { char: "🍿", name: "popcorn movie theater snack buttery" },
      { char: "🍩", name: "doughnut donut pastry sweet glaze" },
      { char: "🍪", name: "cookie chocolate chip sweet biscuit snack" },
      { char: "🌰", name: "chestnut nut autumn roast" },
      { char: "🥜", name: "peanuts peanut nuts snack protein" },
      { char: "🍯", name: "honey pot sweet bee pooh bear" },
      { char: "🥛", name: "glass of milk dairy drink calcium" },
      { char: "🍼", name: "baby bottle milk infant feed" },
      { char: "☕️", name: "hot beverage coffee tea cup espresso" },
      { char: "🫖", name: "teapot brew tea ceremony" },
      { char: "🍵", name: "teacup without handle matcha green tea" },
      { char: "🧃", name: "beverage box juice straw box" },
      { char: "🥤", name: "cup with straw soda drink fast food" },
      { char: "🧋", name: "bubble tea boba milk tea tapioca" },
      { char: "🍶", name: "sake bottle and cup japanese alcohol" },
      { char: "🍺", name: "beer mug pub drink alcohol cheers" },
      { char: "🍻", name: "clinking beer mugs cheers toast pub" },
      { char: "🥂", name: "clinking glasses cheers champagne celebration" },
      { char: "🍷", name: "wine glass red alcohol dinner drink" },
      { char: "🥃", name: "tumbler glass whiskey scotch bourbon on rocks" },
      { char: "🍸", name: "cocktail glass martini olive party bar" },
      { char: "🍹", name: "tropical drink cocktail umbrella vacation" },
      { char: "🍾", name: "bottle with popping cork champagne celebrate new year" },
      { char: "🧊", name: "ice cube cold freeze drink" },
    ],
  },
  {
    id: "activities",
    name: "Mashg'ulot va sayohat",
    icon: "⚽️",
    emojis: [
      { char: "⚽️", name: "soccer ball football sport goal" },
      { char: "🏀", name: "basketball ball hoop nba sport" },
      { char: "🏈", name: "american football nfl touchdown sport" },
      { char: "⚾️", name: "baseball ball strike out sport" },
      { char: "🥎", name: "softball ball sport yellow" },
      { char: "🎾", name: "tennis ball racket court sport match" },
      { char: "🏐", name: "volleyball ball net beach sport" },
      { char: "🎱", name: "pool 8 ball billiards eight ball game" },
      { char: "🏓", name: "ping pong table tennis paddle ball sport" },
      { char: "🏸", name: "badminton birdie shuttlecock sport" },
      { char: "🥊", name: "boxing glove punch combat sport champion" },
      { char: "🥋", name: "martial arts uniform judo karate black belt" },
      { char: "🎯", name: "bullseye target dart hit accurate direct" },
      { char: "🏆", name: "trophy prize win champion award gold" },
      { char: "🥇", name: "1st place medal gold winner champion" },
      { char: "🥈", name: "2nd place medal silver second" },
      { char: "🥉", name: "3rd place medal bronze third" },
      { char: "🏅", name: "sports medal medal ribbon award" },
      { char: "🎖", name: "military medal honor army award" },
      { char: "🎫", name: "ticket admission movie concert pass" },
      { char: "🎟", name: "admission tickets raffle cinema concert" },
      { char: "🎪", name: "circus tent show carnival" },
      { char: "🎨", name: "artist palette paint painting art creative" },
      { char: "🎬", name: "clapper board movie film action director" },
      { char: "🎤", name: "microphone mic sing karaoke music audio" },
      { char: "🎧", name: "headphone headphones music listen audio dj" },
      { char: "🎼", name: "musical score notes sheet music melody" },
      { char: "🎹", name: "musical keyboard piano keys music tune" },
      { char: "🥁", name: "drum music beat percussion rhythm" },
      { char: "🎷", name: "saxophone jazz music brass instrument" },
      { char: "🎺", name: "trumpet brass instrument music fanfare" },
      { char: "🎸", name: "guitar rock instrument strings music" },
      { char: "🎻", name: "violin classical strings instrument music" },
      { char: "🎲", name: "game die dice board game gamble roll luck" },
      { char: "♟", name: "chess pawn board game strategy" },
      { char: "🎮", name: "video game controller gaming xbox playstation" },
      { char: "🎰", name: "slot machine casino jackpot lucky gambling" },
      { char: "🧩", name: "puzzle piece jigsaw solve problem brain" },
      { char: "🚗", name: "automobile car vehicle drive auto" },
      { char: "🚕", name: "taxi cab vehicle yellow ride uber" },
      { char: "🚙", name: "sport utility vehicle suv blue car travel" },
      { char: "🚌", name: "bus school transit travel transit" },
      { char: "🏎", name: "racing car race track formula f1 speed fast" },
      { char: "🚓", name: "police car siren patrol cop law" },
      { char: "🚑", name: "ambulance emergency medical 911 hospital" },
      { char: "🚒", name: "fire engine truck emergency 911 fireman" },
      { char: "🚐", name: "minibus van transport camper" },
      { char: "🛻", name: "pickup truck truck cargo payload" },
      { char: "🚚", name: "delivery truck lorry package cargo shipping" },
      { char: "🚛", name: "articulated lorry semi truck big rig highway" },
      { char: "🚜", name: "tractor farm agriculture vehicle machine" },
      { char: "🛴", name: "kick scooter scooter wheels ride" },
      { char: "🚲", name: "bicycle bike cycle ride pedal exercise" },
      { char: "🛵", name: "motor scooter moped vespa delivery" },
      { char: "🏍", name: "motorcycle bike rider harley speed" },
      { char: "🚨", name: "police car light emergency siren alarm red beacon" },
      { char: "🚔", name: "oncoming police car cop law patrol" },
      { char: "🚍", name: "oncoming bus transit public" },
      { char: "🚘", name: "oncoming automobile car headlight" },
      { char: "🚖", name: "oncoming taxi cab yellow" },
      { char: "🚝", name: "monorail transit train rapid" },
      { char: "🚄", name: "high-speed train bullet shinkansen fast travel" },
      { char: "🚅", name: "bullet train speed express railway" },
      { char: "🚈", name: "light rail train metro transit" },
      { char: "🚂", name: "locomotive steam train engine railway vintage" },
      { char: "🚆", name: "train railway locomotive travel commute" },
      { char: "🚇", name: "metro subway tube underground transit" },
      { char: "🚊", name: "tram trolley streetcar lightrail" },
      { char: "🚉", name: "station train station platform terminal" },
      { char: "✈️", name: "airplane plane flight airport fly travel vacation" },
      { char: "🛫", name: "airplane departure takeoff airport fly vacation" },
      { char: "🛬", name: "airplane arrival landing airport arrived" },
      { char: "🚀", name: "rocket ship space launch blastoff moon fast" },
      { char: "🛸", name: "flying saucer ufo alien space mystery" },
      { char: "🚁", name: "helicopter chopper flight rotors sky" },
      { char: "🛶", name: "canoe kayak boat paddle water river" },
      { char: "⛵️", name: "sailboat sailing yacht boat water lake" },
      { char: "🚤", name: "speedboat motorboat boat fast water ocean" },
      { char: "🛳", name: "passenger ship cruise ocean travel vacation" },
      { char: "⛴", name: "ferry boat water transport commute" },
      { char: "🚢", name: "ship boat freight cargo ocean cruise" },
      { char: "⚓️", name: "anchor boat ship sailor maritime port" },
      { char: "⛽️", name: "fuel pump gas station petrol refill oil" },
      { char: "🚏", name: "bus stop transit wait" },
      { char: "🚦", name: "traffic light vertical stop light signal" },
      { char: "🚥", name: "horizontal traffic light signal" },
      { char: "🗺", name: "world map travel navigation atlas direction" },
    ],
  },
  {
    id: "objects",
    name: "Buyumlar va asboblar",
    icon: "💡",
    emojis: [
      { char: "📱", name: "mobile phone smartphone iphone android cell call" },
      { char: "💻", name: "laptop computer macbook pc work code typing" },
      { char: "🖥", name: "desktop computer monitor screen imac pc" },
      { char: "⌨️", name: "keyboard typing computer tech keys input" },
      { char: "🖱", name: "computer mouse click input peripheral" },
      { char: "🖨", name: "printer print paper office laser ink" },
      { char: "📷", name: "camera photo picture photography snap shoot" },
      { char: "📸", name: "camera with flash photography snap photo flash" },
      { char: "📹", name: "video camera film record tape camcorder" },
      { char: "🎥", name: "movie camera film cinema hollywood video" },
      { char: "📞", name: "telephone receiver phone call ring contact" },
      { char: "☎️", name: "telephone landline vintage rotary call phone" },
      { char: "📺", name: "television tv screen broadcast stream shows" },
      { char: "📻", name: "radio broadcast audio fm music tuning" },
      { char: "🎙", name: "studio microphone podcast recording stream mic" },
      { char: "⏱", name: "stopwatch timer track race count seconds" },
      { char: "⏲", name: "timer clock kitchen countdown" },
      { char: "⏰", name: "alarm clock morning wake up time ring" },
      { char: "🕰", name: "mantelpiece clock vintage antique time" },
      { char: "⌛️", name: "hourglass done time elapsed wait patience" },
      { char: "⏳", name: "hourglass not done sand timer loading time" },
      { char: "📡", name: "satellite antenna dish receiver radar signal" },
      { char: "🔋", name: "battery charge power energy electronics" },
      { char: "🔌", name: "electric plug power socket cord charge" },
      { char: "💡", name: "light bulb idea smart brainstorm energy electricity" },
      { char: "🔦", name: "flashlight torch light dark beam" },
      { char: "🕯", name: "candle wax flame light aroma romantic" },
      { char: "🧯", name: "fire extinguisher safety put out fire" },
      { char: "🗑", name: "wastebasket trash bin delete remove garbage" },
      { char: "💸", name: "money with wings cash spend payment rich fly" },
      { char: "💵", name: "dollar banknote cash money paper bill usd" },
      { char: "💴", name: "yen banknote cash money currency japan" },
      { char: "💶", name: "euro banknote cash money currency europe" },
      { char: "💷", name: "pound banknote cash money currency uk" },
      { char: "🪙", name: "coin money currency metal gold silver" },
      { char: "💰", name: "money bag rich wealth cash fortune treasure" },
      { char: "💳", name: "credit card bank debit payment visa mastercard" },
      { char: "💎", name: "gem stone diamond jewelry precious expensive crystal" },
      { char: "⚖️", name: "balance scale justice legal law court judge" },
      { char: "🪜", name: "ladder climb step high reach" },
      { char: "🧰", name: "toolbox tools repair handyman equipment" },
      { char: "🔧", name: "wrench tool fix mechanic repair adjust spanner" },
      { char: "🔨", name: "hammer tool hit nail build handyman construction" },
      { char: "⚒", name: "hammer and pick tool mine building craft" },
      { char: "🛠", name: "hammer and wrench tools fix settings repair" },
      { char: "⛏", name: "pickaxe tool mining stone craft gold" },
      { char: "🔩", name: "nut and bolt screw hardware construction fastener" },
      { char: "⚙️", name: "gear cog settings machinery system mechanical" },
      { char: "🧱", name: "brick building wall construction clay" },
      { char: "⛓", name: "chains link metal locked bondage captive" },
      { char: "🧲", name: "magnet attraction magnetic science physics" },
      { char: "💣", name: "bomb explosive blow danger fuse blast" },
      { char: "🧨", name: "firecracker fireworks holiday celebration red loud" },
      { char: "🪓", name: "axe chop wood lumberjack lumber" },
      { char: "🔪", name: "kitchen knife chef cooking sharp cut blade" },
      { char: "🗡", name: "dagger sword weapon medieval blade blade" },
      { char: "⚔️", name: "crossed swords battle war combat duel fight" },
      { char: "🛡", name: "shield protect defense armor secure guard" },
      { char: "🔮", name: "crystal ball fortune future magic psychic mystic" },
      { char: "📿", name: "prayer beads rosary religion meditation tasbih" },
      { char: "🧿", name: "nazar amulet evil eye protection lucky blue" },
      { char: "💈", name: "barber pole haircut shaving grooming salon" },
      { char: "⚗️", name: "alembic flask science chemistry lab experiment" },
      { char: "🔭", name: "telescope astronomy stars space moon gaze" },
      { char: "🔬", name: "microscope science lab research biology test" },
      { char: "🩹", name: "adhesive bandage bandaid hurt heal cut wound" },
      { char: "🩺", name: "stethoscope doctor hospital medical heart examine" },
      { char: "💊", name: "pill medicine drug capsule doctor pharmacy sick" },
      { char: "💉", name: "syringe needle vaccine injection blood medical test" },
      { char: "🩸", name: "drop of blood bleed donate hospital test" },
      { char: "🧬", name: "dna genetics biology science evolution test" },
      { char: "🔑", name: "key unlock password secure secret access lock" },
      { char: "🗝", name: "old key vintage antique secret unlock lock" },
      { char: "🚪", name: "door entrance exit room enter open" },
      { char: "🪑", name: "chair seat sit furniture room desk" },
      { char: "🛋", name: "couch and lamp sofa living room comfort furniture" },
      { char: "🛏", name: "bed furniture sleep hotel bedroom rest" },
      { char: "🧸", name: "teddy bear toy plush doll hug cute" },
      { char: "🖼", name: "framed picture art frame wall painting photo" },
      { char: "🛍", name: "shopping bags retail mall purchase buy clothes" },
      { char: "🛒", name: "shopping cart grocery market buy checkout store" },
      { char: "🎁", name: "wrapped gift present box surprise celebration birthday" },
      { char: "🎈", name: "balloon birthday party celebrate red float" },
      { char: "🎉", name: "party popper celebration surprise confetti hooray" },
      { char: "🎊", name: "confetti ball celebrate party festival new year" },
      { char: "✉️", name: "envelope email letter mail message postal contact" },
      { char: "📩", name: "envelope with arrow incoming message inbox received" },
      { char: "📨", name: "incoming envelope mail received message" },
      { char: "📧", name: "e-mail email communication send electronic" },
      { char: "💌", name: "love letter envelope heart romance romantic secret" },
      { char: "📦", name: "package cardboard box parcel shipping deliver amazon" },
      { char: "🏷", name: "label tag price sale brand information" },
      { char: "📊", name: "bar chart statistics analytics data graph trend" },
      { char: "📈", name: "chart increasing graph upward success growth sales" },
      { char: "📉", name: "chart decreasing graph down loss drop recession" },
      { char: "📜", name: "scroll paper diploma ancient proclamation parchment" },
      { char: "📋", name: "clipboard checklist task survey notes form" },
      { char: "📅", name: "calendar date schedule event month plan" },
      { char: "📆", name: "tear-off calendar date appointment day event" },
      { char: "🗓", name: "spiral calendar schedule planner organizer date" },
      { char: "📁", name: "file folder directory computer office documents" },
      { char: "📂", name: "open file folder directory documents storage" },
      { char: "📰", name: "newspaper news journalism press daily headline" },
      { char: "📓", name: "notebook journal diary write school notes" },
      { char: "📕", name: "closed book reading study literature red" },
      { char: "📗", name: "green book reading study library" },
      { char: "📘", name: "blue book reading study textbook" },
      { char: "📙", name: "orange book reading study" },
      { char: "📚", name: "books library study education read school homework" },
      { char: "📖", name: "open book reading literature novel school" },
      { char: "🔖", name: "bookmark tag mark reading save page" },
      { char: "🔗", name: "link url hyperlink connection chain web" },
      { char: "📎", name: "paperclip attach attachment file clip stationery" },
      { char: "🖇", name: "linked paperclips attachment documents connection" },
      { char: "📌", name: "pushpin pin map tack board note notice" },
      { char: "📍", name: "round pushpin map location place mark pin gps" },
      { char: "✂️", name: "scissors cut craft shear trim stationery barber" },
      { char: "🖊", name: "pen ballpoint write ink document signature" },
      { char: "🖋", name: "fountain pen luxury write ink cursive calligraphy" },
      { char: "📝", name: "memo notepad pencil write notes test paper" },
      { char: "✏️", name: "pencil lead write draw erase school edit" },
    ],
  },
  {
    id: "symbols",
    name: "Belgilar va bayroqlar",
    icon: "❤️",
    emojis: [
      { char: "❤️", name: "red heart love romance passion favorite affection" },
      { char: "🧡", name: "orange heart warmth care friendship love" },
      { char: "💛", name: "yellow heart friendship loyalty joy warmth" },
      { char: "💚", name: "green heart nature organic jealousy eco health" },
      { char: "💙", name: "blue heart trust peace harmony loyalty calm" },
      { char: "💜", name: "purple heart luxury royalty mystery compassion" },
      { char: "🖤", name: "black heart dark sorrow grief edge gothic" },
      { char: "🤍", name: "white heart pure innocent peace angel" },
      { char: "🤎", name: "brown heart chocolate autumn cozy earth" },
      { char: "💔", name: "broken heart heartbreak grief sad sorrow breakup" },
      { char: "❣️", name: "heart exclamation love surprise emphasis exclamation mark" },
      { char: "💕", name: "two hearts love affection floating romance pink" },
      { char: "💞", name: "revolving hearts love affection revolving" },
      { char: "💓", name: "beating heart heartbeat love pulse alive" },
      { char: "💗", name: "growing heart affection love pulse heart expand" },
      { char: "💖", name: "sparkling heart sparkle love magical glam glitter" },
      { char: "💘", name: "heart with arrow cupid romance love crush" },
      { char: "💝", name: "heart with ribbon gift present valentine love" },
      { char: "💟", name: "heart decoration purple badge square" },
      { char: "💯", name: "hundred points 100 percent perfect full score real" },
      { char: "💢", name: "anger symbol mad vein popping anime frustrated" },
      { char: "♨️", name: "hot springs onsen steam bath sauna warmth" },
      { char: "⚠️", name: "warning alert caution danger attention sign" },
      { char: "🚸", name: "children crossing school caution safe pedestrian" },
      { char: "🔰", name: "japanese symbol for beginner shoshinsha rookie learn" },
      { char: "♻️", name: "recycling symbol recycle eco green reuse environment" },
      { char: "✅", name: "check mark button approved verified pass done correct yes" },
      { char: "❇️", name: "sparkle green star burst" },
      { char: "✳️", name: "eight spoked asterisk star mark" },
      { char: "❎", name: "cross mark button wrong reject cancel x" },
      { char: "🌐", name: "globe with meridians world web internet global network" },
      { char: "💠", name: "diamond with a dot cute flower crystal kawai" },
      { char: "💤", name: "zzz sleep snoring tired exhausted dream" },
      { char: "🏧", name: "atm sign cash automated teller bank money" },
      { char: "🚾", name: "water closet wc restroom toilet bathroom" },
      { char: "♿️", name: "wheelchair symbol accessible handicap disability access" },
      { char: "🅿️", name: "parking button p vehicle car park lot" },
      { char: "🆕", name: "new button fresh update recent badge" },
      { char: "🆓", name: "free button zero cost gratis giveaway promo" },
      { char: "🆗", name: "ok button okay agree agree done confirm" },
      { char: "🆙", name: "up button level up increase upgrade" },
      { char: "🆒", name: "cool button awesome great nice" },
      { char: "0️⃣", name: "keycap 0 zero number" },
      { char: "1️⃣", name: "keycap 1 one first number" },
      { char: "2️⃣", name: "keycap 2 two second number" },
      { char: "3️⃣", name: "keycap 3 three third number" },
      { char: "4️⃣", name: "keycap 4 four number" },
      { char: "5️⃣", name: "keycap 5 five number" },
      { char: "6️⃣", name: "keycap 6 six number" },
      { char: "7️⃣", name: "keycap 7 seven number lucky" },
      { char: "8️⃣", name: "keycap 8 eight number" },
      { char: "9️⃣", name: "keycap 9 nine number" },
      { char: "🔟", name: "keycap 10 ten top grade" },
      { char: "#️⃣", name: "keycap number sign hashtag pound hash" },
      { char: "*️⃣", name: "keycap asterisk star symbol" },
      { char: "▶️", name: "play button start video music audio forward" },
      { char: "⏸", name: "pause button stop hold audio video break" },
      { char: "⏹", name: "stop button square audio video cancel halt" },
      { char: "⏺", name: "record button red circle audio video rec" },
      { char: "⏭", name: "next track forward skip audio video track" },
      { char: "⏮", name: "previous track rewind back music video" },
      { char: "⏩", name: "fast forward speed up advance fast audio" },
      { char: "⏪", name: "fast reverse rewind backward back track" },
      { char: "🔼", name: "upwards button triangle up increase arrow" },
      { char: "🔽", name: "downwards button triangle down decrease arrow" },
      { char: "➡️", name: "right arrow point east direction forward next" },
      { char: "⬅️", name: "left arrow point west direction back previous" },
      { char: "⬆️", name: "up arrow point north direction top higher" },
      { char: "⬇️", name: "down arrow point south direction bottom lower" },
      { char: "↗️", name: "up right arrow northeast diagonal growth up" },
      { char: "↘️", name: "down right arrow southeast diagonal descent" },
      { char: "↙️", name: "down left arrow southwest diagonal decline" },
      { char: "↖️", name: "up left arrow northwest diagonal elevation" },
      { char: "↕️", name: "up down arrow vertical height dimension" },
      { char: "↔️", name: "left right arrow horizontal width span" },
      { char: "🔄", name: "counterclockwise arrows button refresh reload sync update" },
      { char: "🎵", name: "musical note tune song melody audio sound" },
      { char: "🎶", name: "musical notes music soundtrack song rhythm sing" },
      { char: "➕", name: "plus sign add addition math positive increase" },
      { char: "➖", name: "minus sign subtract subtraction math negative decrease" },
      { char: "➗", name: "division sign divide math split fraction" },
      { char: "✖️", name: "multiplication sign multiply times math math" },
      { char: "🟰", name: "heavy equals sign equals math equal same balance" },
      { char: "♾", name: "infinity eternal endless loop forever limit" },
      { char: "💲", name: "heavy dollar sign usd currency money price cost" },
      { char: "💱", name: "currency exchange trade convert foreign cash forex" },
      { char: "™️", name: "trade mark brand legal copyright tm" },
      { char: "©️", name: "copyright legal rights reserved author" },
      { char: "®️", name: "registered trademark brand legal patent official" },
      { char: "❗️", name: "red exclamation mark warning alert important note attention" },
      { char: "❓", name: "red question mark query ask doubt riddle help" },
      { char: "‼️", name: "double exclamation mark shock emergency attention alert" },
      { char: "⁉️", name: "exclamation question mark disbelief shock wonder what" },
      { char: "❌", name: "cross mark cancel reject wrong no close fail" },
      { char: "⭕️", name: "hollow red circle correct ring ok pass" },
      { char: "🛑", name: "stop sign octagon red traffic halt danger warning" },
      { char: "⛔️", name: "no entry forbidden prohibited sign restricted entry" },
      { char: "🚫", name: "prohibited forbidden no banned restricted cancel" },
      { char: "🏁", name: "chequered flag racing finish formula finish line winner" },
      { char: "🚩", name: "triangular flag red flag warning marker golf pin" },
      { char: "🎌", name: "crossed flags celebration festival japan holiday" },
      { char: "🏴", name: "black flag pirate wave dark sign" },
      { char: "🏳️", name: "white flag surrender peace truce surrender wave" },
      { char: "🏳️‍🌈", name: "rainbow flag pride lgbt freedom equality love" },
      { char: "🇺🇿", name: "flag Uzbekistan uzbek uz toshkent samarkand" },
      { char: "🇷🇺", name: "flag Russia russian moscow ru" },
      { char: "🇺🇸", name: "flag United States usa america american us english" },
      { char: "🇬🇧", name: "flag United Kingdom uk britain british london england" },
      { char: "🇹🇷", name: "flag Turkey turkish istanbul ankara tr" },
      { char: "🇰🇿", name: "flag Kazakhstan kazakh astana almaty kz" },
      { char: "🇰🇬", name: "flag Kyrgyzstan kyrgyz bishkek kg" },
      { char: "🇹🇯", name: "flag Tajikistan tajik dushanbe tj" },
    ],
  },
];

const DEFAULT_POPULAR_EMOJIS = [
  "😂", "😭", "👍", "❤️", "🔥", "🎉", "😊", "😍",
  "👏", "🙏", "✨", "👌", "😎", "🤣", "🥺", "💯",
  "😜", "❌", "😋", "💀", "😅", "😢", "😉", "🥰",
  "🤔", "💪", "🙌", "😴", "🤝", "🥳", "👀", "🫡",
];

export const EmojiPicker: React.FC<EmojiPickerProps> = ({ onSelect, onClose }) => {
  const [activeTab, setActiveTab] = useState<"emoji" | "stickers" | "gifs">("emoji");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("smileys");
  const [recentEmojis, setRecentEmojis] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Load recently used emojis from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem("recent_emojis");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setRecentEmojis(parsed.slice(0, 32));
          return;
        }
      }
    } catch {}
    setRecentEmojis(DEFAULT_POPULAR_EMOJIS);
  }, []);

  // Close on outside click
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        // Also ensure not clicking on the emoji toggle button itself
        const target = event.target as HTMLElement | null;
        if (target && target.closest(".composer-emoji-btn")) return;
        onClose();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  // Handle emoji selection
  const handleEmojiClick = (emoji: string) => {
    onSelect(emoji);
    // Update recents
    try {
      const updated = [emoji, ...recentEmojis.filter((e) => e !== emoji)].slice(0, 32);
      setRecentEmojis(updated);
      localStorage.setItem("recent_emojis", JSON.stringify(updated));
    } catch {}
  };

  // Filtered categories based on search
  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return EMOJI_CATEGORIES;

    return EMOJI_CATEGORIES.map((cat) => ({
      ...cat,
      emojis: cat.emojis.filter(
        (e) => e.char.includes(q) || e.name.toLowerCase().includes(q)
      ),
    })).filter((cat) => cat.emojis.length > 0);
  }, [searchQuery]);

  const scrollToCategory = (catId: string) => {
    setActiveCategory(catId);
    const el = sectionRefs.current[catId];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="telegram-emoji-picker" ref={containerRef}>
      {/* Top Header Tabs (Telegram style: Emoji / Stickers / GIFs) */}
      <div className="emoji-picker-header">
        <button
          type="button"
          className={`emoji-header-tab${activeTab === "emoji" ? " active" : ""}`}
          onClick={() => setActiveTab("emoji")}
        >
          Emoji
        </button>
        <button
          type="button"
          className={`emoji-header-tab${activeTab === "stickers" ? " active" : ""}`}
          onClick={() => setActiveTab("stickers")}
        >
          Stikerlar
        </button>
        <button
          type="button"
          className={`emoji-header-tab${activeTab === "gifs" ? " active" : ""}`}
          onClick={() => setActiveTab("gifs")}
        >
          GIFlar
        </button>
      </div>

      {activeTab === "emoji" ? (
        <>
          {/* Search Bar with Iconsax icon */}
          <div className="emoji-picker-search-bar">
            <SearchNormal1 size="16" variant="Linear" className="emoji-search-icon" />
            <input
              type="text"
              className="emoji-search-input"
              placeholder="Emoji qidirish..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoFocus
            />
            {searchQuery && (
              <button
                type="button"
                className="emoji-search-clear"
                onClick={() => setSearchQuery("")}
                title="Tozalash"
              >
                <CloseCircle size="14" variant="Linear" />
              </button>
            )}
          </div>

          {/* Emoji Body (Scrollable) */}
          <div className="emoji-picker-body" ref={scrollContainerRef}>
            {/* Quick Frequent / Recent Bar (Only when not searching) */}
            {!searchQuery && recentEmojis.length > 0 && (
              <div
                className="emoji-section"
                ref={(el) => (sectionRefs.current["recent"] = el)}
              >
                <div className="emoji-section-title">Tez-tez ishlatilganlar</div>
                <div className="emoji-grid">
                  {recentEmojis.map((char, idx) => (
                    <button
                      key={`recent-${char}-${idx}`}
                      type="button"
                      className="emoji-btn"
                      onClick={() => handleEmojiClick(char)}
                      title={char}
                    >
                      {char}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Categorized Emojis */}
            {filteredCategories.length > 0 ? (
              filteredCategories.map((category) => (
                <div
                  key={category.id}
                  className="emoji-section"
                  ref={(el) => (sectionRefs.current[category.id] = el)}
                >
                  <div className="emoji-section-title">{category.name}</div>
                  <div className="emoji-grid">
                    {category.emojis.map((item) => (
                      <button
                        key={`${category.id}-${item.char}`}
                        type="button"
                        className="emoji-btn"
                        onClick={() => handleEmojiClick(item.char)}
                        title={item.name}
                      >
                        {item.char}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <div className="emoji-no-results">
                Hech qanday emoji topilmadi
              </div>
            )}
          </div>

          {/* Bottom Category Selector Bar (Telegram style) */}
          <div className="emoji-picker-category-bar">
            {!searchQuery && recentEmojis.length > 0 && (
              <button
                type="button"
                className={`category-nav-btn${activeCategory === "recent" ? " active" : ""}`}
                onClick={() => scrollToCategory("recent")}
                title="Yaqinda ishlatilgan"
              >
                🕒
              </button>
            )}
            {EMOJI_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`category-nav-btn${activeCategory === cat.id ? " active" : ""}`}
                onClick={() => scrollToCategory(cat.id)}
                title={cat.name}
              >
                {cat.icon}
              </button>
            ))}
          </div>
        </>
      ) : activeTab === "stickers" ? (
        <div className="emoji-tab-placeholder">
          <div className="placeholder-icon">🎭</div>
          <div className="placeholder-title">Stikerlar tez orada</div>
          <div className="placeholder-desc">Stikerlar to'plami keyingi yangilanishda paydo bo'ladi.</div>
        </div>
      ) : (
        <div className="emoji-tab-placeholder">
          <div className="placeholder-icon">🎬</div>
          <div className="placeholder-title">GIFlar tez orada</div>
          <div className="placeholder-desc">Animatsion GIFlar tez orada qo'shiladi.</div>
        </div>
      )}
    </div>
  );
};

