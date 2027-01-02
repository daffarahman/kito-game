import { progress } from './buildPose.js';
import { food, shop } from '../shop/layout.js';

// The first question is about what the visitor is doing. The second varies
// with the room, so even two people at the same stop have different stories.
const workshop = [
  ['Why build here?', 'At home the cat sits right on my instructions.', 'Somebody here always knows which way a part goes.'],
  ['Do you keep the boxes?', 'I cut out the cover and put it behind the model.', 'Just the lids. I use them to sort parts.'],
  ['What’s in your tool bag?', 'Cutters, a file, and about six caps with no pens.', 'Tweezers. I got tired of chasing headlights across the floor.'],
  ['What takes the longest?', 'Picking a color. I can lose a whole afternoon to that.', 'Getting both sides to match. I keep checking from the front.'],
  ['What was your first kit?', 'A biplane. One wing still points up a little.', 'A car. I painted the windows solid black to hide the seats.'],
  ['Lost any parts lately?', 'One tiny wheel. I found it inside my shoe.', 'A whole propeller. It was stuck to my sleeve.'],
  ['Any painting tips?', 'Try the color on a spare bit of sprue first.', 'I paint the little bits before I put them together.'],
  ['What are you building next?', 'Something small. I’ve got about this much shelf left.', 'A racing car for my little sister. She’s picked out the stripes.'],
];
const store = [
  ['Do you come here often?', 'Every Friday. I check the magazines first.', 'Just when I need paint. Somehow I always leave with a kit.'],
  ['Buying a gift?', 'My friend loves old planes. I’m looking for one we can build together.', 'It was going to be a gift. Then I saw the box art.'],
  ['Ever tried the workshop?', 'I built my last kit over there. Nice big tables.', 'I like to stop by and see what people are making.'],
  ['Found anything good?', 'There’s a whole rack of pocket-sized cars behind the kits.', 'The old planes by the back wall. I love the box art.'],
  ['Any local gossip?', 'Someone’s been camping in the workshop. They even brought a lantern.', 'The cashier built that gold Z. Ask him about it.'],
  ['What do you collect?', 'Old issues of Scale Monthly. I’m missing just two.', 'Anything with a propeller. My shelves look like an airfield.'],
  ['Where do you take a break?', 'The tent by the planes. It’s usually quiet over there.', 'By the noodle machine. I like the smell.'],
  ['What’s in the tall glasses?', 'Hazelnut shakes from Nice Milk. The foam sticks to your nose.', 'Nice Milk. Look for the orange circle beside the coffee machine.'],
];
const counter = [
  ['Can I watch someone build?', 'Sure. Look for a green mat on a customer build table.', 'When someone brings a box to a build table, go say hi.'],
  ['What’s the strangest thing you’ve found?', 'A tiny steering wheel in the till. I kept it for a month.', 'A whole wing tucked inside a magazine. Really good bookmark.'],
  ['Where are the paints?', 'Just inside the glass doors, along the wall. Look for the colored lids.', 'By the entrance. Turn left as you come in from the workshop.'],
  ['You built the gold Z?', 'Sure did. Took me three tries to get the shine right.', 'Yep. My first car kit. I nearly put the steering wheel on backwards.'],
  ['What do you recommend?', 'The little cars on the peg rack. Easy to sneak one more onto a full shelf.', 'Try the classic planes along the back wall. I like the biplane.'],
  ['Where do I get a milkshake?', 'Over by the coffee. The red handle is for hazelnut.', 'Look for the orange Nice Milk sign on the drinks counter.'],
];
const sitting = [
  ['Mind if I stay a bit?', 'Sure. You can see the whole place from down here.', 'Please do. I could use some company.'],
  ['Is that bag comfy?', 'I sat down to try it out. That was a while ago.', 'A little thin, but it beats standing all day.'],
  ['Why the break?', 'I’ve been looking for a tiny part. Figured I’d try floor level.', 'My feet hurt. I’ve been going back and forth between the shelves.'],
];
const tentTalk = [
  ['Room for one more?', 'Only if you can fold up like the instruction sheet.', 'The bag’s a bit narrow. You can have my spot when I get up.'],
  ['What’s it like in there?', 'Quiet. I can still hear the sprue cutter, though.', 'Cozy. I tucked my shoes under the flap.'],
  ['What did you bring?', 'A flashlight and the new Scale Monthly.', 'A pillow. I meant to bring a book, too.'],
];
const stops = {
  paint: ['I’m torn between two colors.', 'What color would you pick?', 'Deep green, with a little silver around the edges.', 'Red. I always end up picking red.'],
  tools: ['Look at the point on that brush.', 'What’s the tiny brush for?', 'The dials in a cockpit. Just a dot of white on each one.', 'Headlights. I like to add a tiny glint.'],
  photo: ['The light’s perfect here.', 'How do you frame a shot?', 'Get right down to wheel height. Makes a little car look huge.', 'I fill the frame with my favorite detail.'],
  box: ['I love opening a fresh kit.', 'What do you take out first?', 'The manual. I like to see the last page first.', 'The sprues. I want to know what I’m up against.'],
  manual: ['Hang on, I’m counting the steps.', 'Do you follow the steps in order?', 'Almost. I always skip ahead to the wheels.', 'Every single one, ever since the upside-down cockpit.'],
  sprue: ['Those little pieces look delicate.', 'How do you cut out tiny parts?', 'One little tab at a time. I keep a finger on the part.', 'Slowly, over the box lid. It catches the ones that jump.'],
  mini: ['Just one more for the collection.', 'Which mini are you missing?', 'The Skyline. The one with the big rear wing.', 'The shuttle. I saved it a spot right in the middle.'],
  camp: ['I could camp here all week.', 'What would you bring?', 'A pillow. They seem to have everything else.', 'A stack of magazines and a cup of noodles.'],
  catalog: ['I remember this cover!', 'What’s inside?', 'A paint guide. I still have the page folded over.', 'A photo spread of tiny cars on a real street.'],
  stock: ['I’m trying to pick just one.', 'What caught your eye?', 'The photo on that top row. I’d frame it.', 'I keep coming back to the older kits.'],
  mat: ['I like watching people build.', 'Want to help?', 'I’ll keep an eye out for any pieces that go flying.', 'I’m better at cheering from this side of the table.'],
  shelf: ['Quite a stack of kits here.', 'How do you pick the next kit?', 'I close my eyes and point.', 'I pick the one I’ve had the longest. It’s only fair.'],
  display: ['Some day I’ll fill a whole cabinet.', 'How do you arrange your models?', 'Oldest to newest. You can see where I learned to paint.', 'By color. The red ones get a whole shelf.'],
  returns: ['I can build my kit here!', 'Do you bring your own tools?', 'Yep, I bring my mat and cutters.', 'Everything fits in my bag.'],
  checkout: ['Just waiting my turn.', 'What are you here for?', 'I want to ask about the gold car.', 'I’m checking if the next issue of Scale Monthly is in.'],
  snack: ['I can smell the hazelnuts from here.', 'What’s good here?', 'The Nice Milk shake. I always save the foam for last.', 'Try the noodles if you want something hot.'],
};

function scene(p, time) {
  if (p.sleep > 0.3 && !p.awake) return 'sleep';
  if (p.react > time && p.reaction) return p.reaction === 'display' ? 'complete' : p.reaction;
  if (p.clerk) return 'clerk';
  if (p.stop?.shelter) return p.tentProgress > 0.8 ? 'tent' : 'flap';
  if (p.rest > 0.45) return 'sit';
  if (p.build) return 'building';
  if (p.parcel) return 'carry';
  if (p.snack) return p.snack.finished ? 'discard' : 'break';
  if (p.sit > 0.45) return 'seat';
  if (p.stop?.order != null) return 'order';
  if (p.stop?.fetch) return 'fetch';
  if (p.path.length || p.speed > 0.1) return 'walk';
  if (p.stop?.id === 'clerk') return 'checkout';
  return p.stop?.object?.type ?? p.stop?.id;
}

function exchange(p, kind, inStore) {
  const object = p.stop?.object;
  switch (kind) {
    case 'flap': return ['Watch your head on the flap.', 'Going camping?', 'Just taking a breather in the tent.', 'I want to see if my feet fit inside.'];
    case 'seat': return ['Hey! Taking a break too?', 'Comfortable?', 'Very. I can watch the whole workshop from here.', 'I might stay for another five minutes.'];
    case 'walk': return [inStore ? 'Hey! Just stretching my legs.' : 'Oh, hey! Taking a walk too?', 'Where are you headed?',
      p.stop?.rest ? 'Back to my sleeping bag. I can barely keep my eyes open.'
        : p.stop?.x > shop.left ? 'Just doing a lap of the shop. I always miss something.'
          : inStore ? 'Back to the workshop. I want to see what everyone’s building.'
            : 'Just wandering around the workshop. It’s good to get up from the bench.',
      'Taking the long way round. It helps me think.'];
    case 'carry': return p.customer ? [
      p.parcel.paid ? 'All paid up. Time to head home.' : 'Just off to pay for this one.',
      'Which kit did you pick?', 'The ' + p.parcel.object.name + '. I’ve got a spot for it on my shelf.',
    ] : ['Careful, I’ve got my hands full.', 'What’s in the box?',
      'It’s the ' + p.parcel.object.name + '. I’ve got a spot at the build table.',
      'The ' + p.parcel.object.name + '. Lighter than it looks!'];
    case 'fetch': return ['I’m picking out a kit.', 'Need a hand?', 'Thanks, I’ve got this one. Just leave me a little room.', 'Could you keep the doorway clear for me?'];
    case 'order': return ['Time for a break.', 'What are you getting?', food[p.stop.order] + '. My usual.', 'I’ve been craving ' + food[p.stop.order] + ' all day.'];
    case 'break': return [p.snack.product ? 'Just taking a sip.' : 'Hang on, these are hot!',
      p.snack.product ? 'How’s the ' + food[p.snack.product] + '?' : 'How are the noodles?', ...[
        ['The broth is great. I’m saving it for last.', 'Spicier than I expected. My eyes are watering.'],
        ['Black, two sugars. Just right.', 'I can feel my hands shaking already.'],
        ['Still cold! Want one? The machine’s by the coffee.', 'All bubbles. I opened it a bit too fast.'],
        ['Nice and tart. Tastes like summer.', 'I could drink a whole case of this.'],
        ['Tastes like toasted hazelnuts. Want me to show you the machine?', 'So thick I can stand the straw straight up.'],
      ][p.snack.product]];
    case 'discard': return ['That hit the spot.', 'All done?', 'Yep. Just looking for the bin.', 'Down to the last drop. Think I can make the throw?'];
    case 'hit': case 'miss': return ['Whoa! Easy there.', 'Sorry! Are you okay?', 'I’m fine. Maybe aim at the bin next time?', 'Yeah. You gave me a good scare, though.'];
    case 'complete': return ['Hey, you finished it!', 'How does it look?', 'Good enough for the front of the cabinet.', 'I’d take it to the photo booth before you put it away.'];
    case 'fit': case 'cut': case 'open': return ['I saw that!', 'How am I doing?', 'Good so far. Keep the manual handy.', 'Pretty good. I’d have lost a piece by now.'];
    case 'painted': return ['I saw the new paint!', 'Think it suits it?', 'Yeah, it brings out the little details.', 'It’s growing on me. I’d add a stripe.'];
    case 'model': case 'sample': {
      const name = object.item?.model.name ?? object.kit.name;
      return ['I was just looking at the ' + name + '.', 'What do you like about it?', 'The shape. You can tell what it is from across the room.', 'All those little details. You have to get close to see them.'];
    }
    default: return stops[kind] ?? (inStore
      ? ['Hey, just browsing.', 'Shopping for someone?', 'My dad. He got me into this.', 'Me, mostly. I’ve still got room for one more.']
      : ['Hey, how’s it going?', 'Working on anything?', 'An old kit I started years ago. Finally found the manual.', 'I’m between builds. Looking for ideas.']);
  }
}

export function startDialogue(person, time, random, wake, wakeNow) {
  const kind = scene(person, time);
  const inStore = person.x > shop.left;
  const pick = (items, last) => {
    const pool = items.filter(item => item !== last);
    return pool.length ? pool[Math.floor(random() * pool.length)] : items[0];
  };
  const extra = inStore ? store : workshop;
  const freshTopic = topics => (person.lastTopic = pick(topics, person.lastTopic));
  const pair = topics => {
    const first = freshTopic(topics);
    return [first, pick(topics, first)];
  };
  function page(line, topics, bye = 'See you around.') {
    return {
      person, line, choices: [...topics.map(([text]) => text), bye],
      choose(index) {
        if (!topics[index]) return null;
        const [, ...responses] = topics[index];
        const reply = pick(responses, person.lastReply);
        person.lastReply = reply;
        if (topics[index] === wakeUp) {
          wake();
          return page(reply, pair(person.clerk ? counter : sitting));
        }
        return page(reply, topics.filter((_, i) => i !== index), bye);
      },
    };
  }
  const wakeUp = ['Psst. You awake?', ...(person.clerk
    ? ['Huh? Oh! Welcome in. How can I help?', 'I’m up! Sorry, it’s been a quiet shift.']
    : ['Mm? Oh, hey. Must’ve drifted off.', 'I’m awake. What did I miss?'])];
  const hello = lines => (person.lastHello = pick(lines, person.lastHello));
  if (kind === 'building') {
    const job = person.build;
    const { name, kit } = job.object;
    const done = Math.floor(progress(job));
    const finished = job.stage !== 'work' || done === job.count;
    const part = kit.parts?.[kit.partIds?.[done]]?.name;
    const lines = finished ? [
      'There! The ' + name + ' is ready to go home.',
      'All ' + job.count + ' pieces accounted for!',
      'I’m going to carry this one home very slowly.',
    ] : !done ? [
      'Just getting my ' + name + ' laid out.',
      'Fresh sprues! This is my favorite bit.',
      'Got my cutters, got my mat… ready.',
    ] : done < job.count / 2 ? [
      'Careful… this one’s tiny.',
      'Come have a look at the ' + name + '.',
      'I’ve fitted ' + done + ' pieces so far.',
    ] : [
      'Starting to look like the picture, huh?',
      'I can finally see the shape of it.',
      'Nearly there. I’m saving the fiddly bits for last.',
    ];
    const topics = finished ? [
      ['Where will you put it?', 'On the shelf by my window. I cleared a spot this morning.', 'Right beside my first kit. You should see the difference.'],
      ['Can I have a closer look?', 'Sure! Look at the little seams along the sides.', 'Here, take a look. I’m keeping both hands on it, though.'],
      ['Another one tomorrow?', 'Maybe. I promised myself I’d finish this one first.', 'I’ve already picked out the next box.'],
      ['Happy with it?', 'Very. I only dropped one part this time!', 'Ask me again after I get it home in one piece.'],
    ] : [
      ['How far along are you?', done + ' of ' + job.count + ' pieces fitted.' + (part ? ' Next up, ' + part + '.' : '')],
      ['Can I watch?', 'Of course. If anything flies off, keep an eye on where it lands.', 'Sure, come round this side. You can see the cuts better.'],
      ['Did you bring all this?', 'Yep. The mat rolls up and the cutters fit in my pocket.', 'I bring my own tools. All I need here is a clear table.'],
      ['Why this kit?', 'The ' + name + ' has been on my wish list for ages.', 'I saw a finished ' + name + ' and wanted one of my own.'],
      ['Any tricks for cutting?', 'I leave a little nub, then trim it flush.', 'I hold the part with one hand so it doesn’t ping away.'],
      kit.category === 'car'
        ? ['What’s tricky on a car?', 'Getting all four wheels to touch the table.', 'The windows. One fingerprint and it looks like fog.']
        : ['What’s tricky on a plane?', 'Keeping the wings level. I check from the nose.', 'The landing gear. Those little legs love to wander.'],
    ];
    const first = pick(topics.filter(([label]) => label !== person.lastBuildTopic));
    person.lastBuildTopic = first[0];
    return page(hello(lines), [first, pick(topics, first)], finished ? 'Safe trip home!' : 'I’ll let you get back to it.');
  }
  if (kind === 'sleep') {
    const asleep = page(hello(['Zzz… five more minutes…', 'Mmm… where’s the other wing…', 'Zzz…']),
      [wakeUp, ['(Whisper) Sweet dreams.', 'Mmm… thanks… zzz…', '…just one more piece…']], 'Let them sleep.');
    return wakeNow ? asleep.choose(0) : asleep;
  }
  if (kind === 'clerk') return page(hello(['Welcome to Kito! Need a hand?', 'Hey! What can I help you find?', 'Hi there. Looking for a kit?']), pair(counter));
  if (kind === 'tent') return page(hello(['Hey! Can you see me in here?', 'Mind leaving the flap open?', 'Found a little quiet spot.']), pair(tentTalk));
  if (kind === 'sit') return page(hello(['Hey. Taking a break too?', 'Oh, hi! There’s room here.', 'Nice to be off my feet.']), pair(sitting));
  const [line, ...topic] = exchange(person, kind, inStore);
  const alternate = {
    walk: 'Hey! I can stop for a minute.', carry: 'Whew. I could use a breather.',
    break: 'Caught me on my break.', order: 'My turn at the machine!',
    box: 'I always keep the box art.', paint: 'So many colors to choose from.',
    photo: 'Hold still. That would make a great shot.', mat: 'I like this spot by the bench.',
    hit: 'Ouch! What was that for?', miss: 'That was close!',
    complete: 'You got the last piece in!', painted: 'That color really stands out.',
  }[kind];
  return page(alternate ? hello([line, alternate]) : line, [topic, freshTopic(extra)]);
}
