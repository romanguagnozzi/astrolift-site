/* AstroLift sample team page: one page, four versions. team-sample.html?competition=rocketry */
(function () {
  'use strict';

  var PAGES = {
    "dbf": {
      "scene": "dbf",
      "name": "DBF",
      "long": "Design/Build/Fly",
      "build": "This is where your team describes its aircraft: the missions it is built for, how it has changed since last season and what you are trying next. Two or three short paragraphs are plenty.",
      "needs": [
        [
          "Carbon fiber and epoxy",
          "Materials",
          "Wing skins and the main spar",
          600,
          45
        ],
        [
          "Motors and batteries",
          "Parts",
          "Two flight sets and a spare",
          450,
          70
        ],
        [
          "Travel to the fly-off",
          "Travel",
          "Van and lodging for the flight crew",
          1800,
          20
        ],
        [
          "Entry fee and tools",
          "Funding",
          "Registration, blades, sandpaper and glue",
          300,
          100
        ]
      ],
      "roles": [
        "Team captain",
        "Aerodynamics",
        "Structures",
        "Propulsion",
        "Pilot",
        "Sponsorship"
      ],
      "goal": 3150,
      "pct": 40
    },
    "sae-aero": {
      "scene": "aero",
      "name": "SAE Aero",
      "long": "SAE Aero Design",
      "build": "This is where your team describes its aircraft: the class you entered, how the cargo is loaded and how much you plan to lift. Two or three short paragraphs are plenty.",
      "needs": [
        [
          "Balsa and spruce",
          "Materials",
          "Ribs, spars and a spare wing",
          500,
          60
        ],
        [
          "Servos and motor",
          "Parts",
          "A full set of controls, plus the motor",
          650,
          30
        ],
        [
          "Shipping the aircraft",
          "Travel",
          "A crate long enough for the wing",
          900,
          10
        ],
        [
          "Entry fee",
          "Funding",
          "Team registration for the season",
          800,
          50
        ]
      ],
      "roles": [
        "Team captain",
        "Wing design",
        "Cargo bay",
        "Controls",
        "Pilot",
        "Sponsorship"
      ],
      "goal": 2850,
      "pct": 35
    },
    "rocketry": {
      "scene": "rocket",
      "name": "Rocketry",
      "long": "High-power rocketry",
      "build": "This is where your team describes its rocket: the target altitude, the payload it carries and how it comes back down. Two or three short paragraphs are plenty.",
      "needs": [
        [
          "Rocket motors",
          "Parts",
          "One for the test flight, one for the competition",
          1400,
          25
        ],
        [
          "Airframe tubing",
          "Materials",
          "Fiberglass for the body and nose cone",
          700,
          55
        ],
        [
          "Flight computer",
          "Parts",
          "Two, so the parachutes have a backup",
          350,
          100
        ],
        [
          "Travel to the launch",
          "Travel",
          "Truck, trailer and lodging",
          2200,
          15
        ]
      ],
      "roles": [
        "Team captain",
        "Airframe",
        "Propulsion",
        "Recovery",
        "Avionics",
        "Safety"
      ],
      "goal": 4650,
      "pct": 30
    },
    "cubesat": {
      "scene": "cubesat",
      "name": "CubeSat",
      "long": "Student-built satellites",
      "build": "This is where your team describes its satellite: what it will measure, how it talks to the ground and how far along the build is. Two or three short paragraphs are plenty.",
      "needs": [
        [
          "Solar cells",
          "Parts",
          "Enough for the body and both wings",
          2400,
          20
        ],
        [
          "Radio and antenna",
          "Parts",
          "To send data back to the ground station",
          1900,
          35
        ],
        [
          "Vibration testing",
          "Funding",
          "Lab time to prove it survives launch",
          1500,
          0
        ],
        [
          "Aluminum for the frame",
          "Materials",
          "Stock for the flight frame and a spare",
          300,
          80
        ]
      ],
      "roles": [
        "Project manager",
        "Power",
        "Communications",
        "Structure",
        "Flight software",
        "Ground station"
      ],
      "goal": 6100,
      "pct": 23
    }
  };

  function $(id) { return document.getElementById(id); }
  function money(n) { return '$' + n.toLocaleString('en-US'); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

  var id = new URLSearchParams(location.search).get('competition');
  if (!PAGES.hasOwnProperty(id)) id = 'dbf';
  var p = PAGES[id];

  if (id !== 'dbf') {
    $('scene').querySelector('img').src = 'media/scenes/' + p.scene + '-wide.svg';
    $('crumb').textContent = p.name;
    $('crumb').href = 'teams.html?competition=' + id;
    $('f-comp').textContent = p.long;
    $('build').textContent = p.build;
    $('needs').textContent = '';
    p.needs.forEach(function (n) {
      var li = el('li'), a = el('div'), b = el('div'), bar = el('span', 'bar');
      a.appendChild(el('h3', '', n[0]));
      a.appendChild(el('p', '', n[1] + '. ' + n[2] + '.'));
      b.appendChild(el('p', 'amount', money(n[3])));
      b.appendChild(el('p', 'pct', n[4] + '% pledged'));
      bar.style.setProperty('--v', n[4]);
      bar.appendChild(el('span'));
      [a, b, bar].forEach(function (x) { li.appendChild(x); });
      $('needs').appendChild(li);
    });
    $('roles').textContent = '';
    p.roles.forEach(function (r) { var d = el('div'); d.appendChild(el('dt', '', r)); d.appendChild(el('dd', '', 'Your name')); $('roles').appendChild(d); });
    $('goal').textContent = money(p.goal) + ' goal';
    $('goal-pct').textContent = p.pct + '% pledged, example';
    $('goal-line').textContent = p.pct + '% pledged. Example numbers.';
    $('goal-bar').style.setProperty('--v', p.pct);
  }
  [].forEach.call(document.querySelectorAll('[data-pick]'), function (a) {
    if (a.dataset.pick === id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  });

  /* The moving drawing, on screens that can run it */
  window.ASTRO.scenes().then(function (engine) {
    var box = $('scene');
    engine.time = 1;
    engine.add(box, [{ el: box, drawing: new window.ASTRO_SCENES.Drawing(p.scene, { wide: true, shift: [0.16, 0] }) }]);
  }).catch(function () {});
})();
