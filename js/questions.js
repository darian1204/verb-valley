/* Verb Valley - questions.js
 * Question bank: 5 worlds x (2 levels x 4 + boss 4) = 60 multiple-choice questions.
 * q = { id, prompt, options (exactly 4), answer (index of the one correct option), explain }. */
(function () {
  'use strict';
  var VV = (window.VV = window.VV || {});

  function q(id, prompt, options, answer, explain) {
    return { id: id, prompt: prompt, options: options, answer: answer, explain: explain };
  }

  VV.QUESTIONS = {
    /* World 1 - Verb to be */
    1: {
      levels: [
        [
          q("1-1-q1", "I ___ a student.", ["is", "am", "are", "be"], 1,
            "Use \"am\" only with I."),
          q("1-1-q2", "She ___ my sister.", ["is", "am", "are", "be"], 0,
            "Use \"is\" with he, she and it."),
          q("1-1-q3", "You ___ my best friend.", ["is", "am", "are", "be"], 2,
            "Use \"are\" with you, we and they."),
          q("1-1-q4", "The boys ___ in the park.", ["is", "am", "be", "are"], 3,
            "\"The boys\" means more than one, so use \"are\".")
        ],
        [
          q("1-2-q1", "I ___ tired. I feel great!", ["is not", "are not", "am not", "not"], 2,
            "The negative of \"I am\" is \"I am not\"."),
          q("1-2-q2", "We ___ late. We are on time.", ["isn't", "am not", "don't", "aren't"], 3,
            "Use \"aren't\" with we, you and they."),
          q("1-2-q3", "Are you ready? Yes, I ___.", ["am", "are", "is", "do"], 0,
            "Answer with the same verb as the question: \"Yes, I am.\""),
          q("1-2-q4", "Is she your teacher? No, she ___.", ["aren't", "isn't", "doesn't", "am not"], 1,
            "Use \"isn't\" with she in a short answer.")
        ]
      ],
      boss: {
        questions: [
          q("1-B-q1", "___ you and your sister twins?", ["Is", "Am", "Do", "Are"], 3,
            "\"You and your sister\" means you (plural), so use \"Are\"."),
          q("1-B-q2", "My brother and I ___ in the same class.", ["is", "are", "am", "be"], 1,
            "\"My brother and I\" means we, so use \"are\"."),
          q("1-B-q3", "Are Tom and Ana here? Yes, they ___.", ["are", "is", "do", "am"], 0,
            "Short answer with they: \"Yes, they are.\""),
          q("1-B-q4", "Choose the correct sentence.",
            ["She aren't at school.", "I isn't a student.", "He's not at home.", "They am not late."], 2,
            "\"He's not\" means \"He is not\". The others should be: She isn't, I'm not, They aren't.")
        ]
      }
    },

    /* World 2 - Present simple */
    2: {
      levels: [
        [
          q("2-1-q1", "I ___ milk every morning.", ["drink", "drinks", "drinking", "to drink"], 0,
            "Use the base form of the verb with I."),
          q("2-1-q2", "She ___ to school by bus.", ["go", "going", "goes", "gos"], 2,
            "With he, she and it, the verb \"go\" becomes \"goes\"."),
          q("2-1-q3", "They ___ football on Sundays.", ["plays", "playing", "to play", "play"], 3,
            "Use the base form of the verb with they."),
          q("2-1-q4", "My dad ___ at a bank.", ["work", "works", "working", "is work"], 1,
            "\"My dad\" is he, so add -s to the verb.")
        ],
        [
          q("2-2-q1", "He ___ his teeth twice a day.", ["brush", "brushs", "brushing", "brushes"], 3,
            "After -sh, -ch, -s, -x and -o, add -es."),
          q("2-2-q2", "The baby ___ a lot at night.", ["cry", "cries", "crys", "crying"], 1,
            "A consonant + y changes to -ies: cries."),
          q("2-2-q3", "We ___ like spicy food.", ["doesn't", "not", "don't", "aren't"], 2,
            "Use \"don't\" with I, you, we and they."),
          q("2-2-q4", "___ your sister like pizza?", ["Does", "Do", "Is", "Are"], 0,
            "Use \"Does\" with he, she and it.")
        ]
      ],
      boss: {
        questions: [
          q("2-B-q1", "It ___ rain much in the desert.", ["don't", "isn't", "doesn't", "not"], 2,
            "Use \"doesn't\" with it."),
          q("2-B-q2", "Do you walk to school? No, I ___.", ["don't", "doesn't", "am not", "not"], 0,
            "The short answer uses \"do\": \"No, I don't.\""),
          q("2-B-q3", "She doesn't ___ coffee.", ["drinks", "drink", "drinking", "drank"], 1,
            "After \"doesn't\", use the base form without -s."),
          q("2-B-q4", "What time ___ the movie start?", ["do", "is", "are", "does"], 3,
            "\"The movie\" is it, so use \"does\" in the question.")
        ]
      }
    },

    /* World 3 - Articles, plurals, vocabulary */
    3: {
      levels: [
        [
          q("3-1-q1", "I have ___ apple in my bag.", ["a", "two", "many", "an"], 3,
            "Use \"an\" before a vowel sound."),
          q("3-1-q2", "One box, two ___.", ["boxs", "boxes", "boxies", "boxen"], 1,
            "Words ending in -x take -es in the plural."),
          q("3-1-q3", "A place where you buy books is a ___.", ["bookstore", "bakery", "bank", "school"], 0,
            "A bookstore is a store that sells books."),
          q("3-1-q4", "One child, two ___.", ["childs", "childes", "children", "childrens"], 2,
            "\"Child\" has an irregular plural: children.")
        ],
        [
          q("3-2-q1", "She is ___ university student.", ["an", "a", "two", "many"], 1,
            "\"University\" starts with a \"you\" sound, so use \"a\", not \"an\"."),
          q("3-2-q2", "Your mother's mother is your ___.", ["grandmother", "aunt", "sister", "cousin"], 0,
            "The mother of your mother is your grandmother."),
          q("3-2-q3", "Mrs. Lee has three ___.", ["babys", "babyes", "babis", "babies"], 3,
            "A consonant + y changes to -ies in the plural."),
          q("3-2-q4", "Ten ___ are waiting for the bus.", ["person", "a person", "people", "peoples"], 2,
            "\"People\" is the plural of \"person\".")
        ]
      ],
      boss: {
        questions: [
          q("3-B-q1", "Look at ___ moon! It is so big tonight.", ["the", "a", "an", "two"], 0,
            "There is only one moon, so use \"the\"."),
          q("3-B-q2", "My ___ are very cold. I need warm socks.", ["foots", "foot", "feet", "feets"], 2,
            "\"Foot\" has an irregular plural: feet."),
          q("3-B-q3", "He is ___ honest man.", ["a", "two", "many", "an"], 3,
            "The \"h\" in \"honest\" is silent, so it starts with a vowel sound: an honest man."),
          q("3-B-q4", "A person who cooks in a restaurant is a ___.", ["pilot", "chef", "farmer", "driver"], 1,
            "A chef cooks food in a restaurant.")
        ]
      }
    },

    /* World 4 - There is / there are, prepositions, can / can't */
    4: {
      levels: [
        [
          q("4-1-q1", "There ___ a cat on the sofa.", ["are", "be", "is", "have"], 2,
            "Use \"there is\" with one thing."),
          q("4-1-q2", "There ___ two chairs in the room.", ["is", "am", "be", "are"], 3,
            "Use \"there are\" with more than one thing."),
          q("4-1-q3", "The mouse is ___ the bed. It is hiding below it.", ["on", "under", "in", "to"], 1,
            "\"Under\" means below something."),
          q("4-1-q4", "A bird ___ fly, but a dog can't.", ["can", "can't", "cans", "is"], 0,
            "Birds can fly, but dogs cannot.")
        ],
        [
          q("4-2-q1", "There ___ any milk in the fridge. We need some.", ["isn't", "aren't", "doesn't", "not"], 0,
            "Milk is uncountable, so use \"there isn't any\"."),
          q("4-2-q2", "There ___ many people at the party.", ["isn't", "not", "aren't", "don't"], 2,
            "\"People\" is plural, so use \"there aren't\"."),
          q("4-2-q3", "The car is in ___ of the house, not behind it.", ["next", "front", "top", "side"], 1,
            "We say \"in front of\" for the place before something."),
          q("4-2-q4", "Can you swim? No, I ___.", ["don't", "can", "am not", "can't"], 3,
            "The short answer uses \"can\": \"No, I can't.\"")
        ]
      ],
      boss: {
        questions: [
          q("4-B-q1", "How many students ___ there in your class?", ["is", "are", "do", "does"], 1,
            "\"Students\" is plural, so use \"are there\"."),
          q("4-B-q2", "The bank is ___ the school and the post office.", ["on", "under", "in", "between"], 3,
            "Use \"between\" for a place with one thing on each side."),
          q("4-B-q3", "Is there a pool in your school? No, there ___.", ["aren't", "doesn't", "isn't", "can't"], 2,
            "Answer with the same verb as the question: \"No, there isn't.\""),
          q("4-B-q4", "She can't ___ a bike, so she walks to school.", ["ride", "rides", "riding", "to ride"], 0,
            "After \"can\" and \"can't\", use the base verb.")
        ]
      }
    },

    /* World 5 - Past simple and wh-questions */
    5: {
      levels: [
        [
          q("5-1-q1", "I ___ at home yesterday.", ["were", "was", "am", "be"], 1,
            "Use \"was\" with I, he, she and it in the past."),
          q("5-1-q2", "Where ___ your parents last night? At a party.", ["were", "was", "did", "are"], 0,
            "\"Parents\" is plural, so use \"were\" in the past."),
          q("5-1-q3", "We ___ football last Saturday.", ["plays", "play", "playing", "played"], 3,
            "Add -ed to a regular verb for a finished action."),
          q("5-1-q4", "She ___ to the park yesterday.", ["goed", "go", "went", "gone"], 2,
            "\"Go\" is irregular. Its past form is \"went\".")
        ],
        [
          q("5-2-q1", "We ___ pizza for dinner last night.", ["eat", "eated", "ate", "eaten"], 2,
            "The past form of \"eat\" is \"ate\"."),
          q("5-2-q2", "He ___ a new bike last week.", ["buyed", "bought", "buy", "buys"], 1,
            "The past form of \"buy\" is \"bought\"."),
          q("5-2-q3", "Who ___ this cake? My mom made it.", ["made", "make", "maked", "making"], 0,
            "Here \"Who\" is the subject, so we don't use \"did\": Who made this cake?"),
          q("5-2-q4", "What ___ you do last weekend?", ["do", "does", "are", "did"], 3,
            "Use \"did\" to make questions in the past simple.")
        ]
      ],
      boss: {
        questions: [
          q("5-B-q1", "___ did she leave home? At 6 pm.", ["What", "Where", "Who", "When"], 3,
            "We ask about time with \"When\"."),
          q("5-B-q2", "Why ___ he angry yesterday? He lost his phone.", ["did", "were", "was", "is"], 2,
            "\"He\" is singular, so use \"was\" in the past."),
          q("5-B-q3", "How ___ you get to school yesterday? By bus.", ["do", "did", "were", "are"], 1,
            "Use \"did\" with the base verb \"get\" in past questions."),
          q("5-B-q4", "I didn't ___ Tom at school yesterday.", ["see", "saw", "seen", "sees"], 0,
            "After \"didn't\", use the base form of the verb.")
        ]
      }
    }
  };
})();
