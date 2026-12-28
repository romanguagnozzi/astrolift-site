/*
  ASTROLIFT TEAMS
  ===============
  This is the only file to edit when a team joins. You never need to touch the design.

  To add a team:
    1. Copy the block below, from { to },
    2. Paste it right under the line that says  teams: [
    3. Change the words and save.

    {
      team: 'Full Team Name',
      school: 'Full University Name',
      competition: 'dbf',              // dbf, sae-aero, rocketry or cubesat
      status: 'Live',                  // Live or Funded
      page: 'team-their-name.html',    // the page to open. Leave as '' if there is none yet
      needs: [                         // type is funding, materials, parts or travel
        { item: 'Carbon fiber', type: 'materials' },
        { item: 'Motors', type: 'parts' }
      ],
      boardTeam: 'Team Name',          // optional: a shorter team name for the board
      boardSchool: 'Univ Name'         // optional: a shorter school name for the board
    },

  The board, cards, search, filters and the homepage update by themselves, and one
  "Your team here" row goes away for each team you add. The board fits 19 letters and
  shortens longer names itself; use the two optional lines if you want other words.
  When you no longer want the samples, delete the four blocks that say  sample: true.

  Only add a team after it has agreed to be listed here.
*/
window.ASTROLIFT_DATA = {

  competitions: {
    'dbf':      { name: 'DBF',      long: 'Design/Build/Fly', art: 'dbf' },
    'sae-aero': { name: 'SAE Aero', long: 'SAE Aero Design',  art: 'aero' },
    'rocketry': { name: 'Rocketry', long: 'High-power rocketry', art: 'rocket' },
    'cubesat':  { name: 'CubeSat',  long: 'Student-built satellites', art: 'cubesat' }
  },

  teams: [

    {
      sample: true,
      team: 'Sample DBF team',
      school: 'Your university',
      competition: 'dbf',
      status: 'Sample',
      page: 'team-sample.html?competition=dbf',
      needs: [
        { item: 'Carbon fiber', type: 'materials' },
        { item: 'Motors and batteries', type: 'parts' },
        { item: 'Travel to the fly-off', type: 'travel' },
        { item: 'Entry fee and tools', type: 'funding' }
      ]
    },

    {
      sample: true,
      team: 'Sample aero team',
      school: 'Your university',
      competition: 'sae-aero',
      status: 'Sample',
      page: 'team-sample.html?competition=sae-aero',
      needs: [
        { item: 'Balsa and spruce', type: 'materials' },
        { item: 'Servos', type: 'parts' },
        { item: 'Shipping the aircraft', type: 'travel' },
        { item: 'Entry fee', type: 'funding' }
      ]
    },

    {
      sample: true,
      team: 'Sample rocket team',
      school: 'Your university',
      competition: 'rocketry',
      status: 'Sample',
      page: 'team-sample.html?competition=rocketry',
      needs: [
        { item: 'Rocket motors', type: 'parts' },
        { item: 'Airframe tubing', type: 'materials' },
        { item: 'Flight computer', type: 'parts' },
        { item: 'Travel to the launch', type: 'travel' }
      ]
    },

    {
      sample: true,
      team: 'Sample CubeSat team',
      school: 'Your university',
      competition: 'cubesat',
      status: 'Sample',
      page: 'team-sample.html?competition=cubesat',
      needs: [
        { item: 'Solar cells', type: 'parts' },
        { item: 'Radio and antenna', type: 'parts' },
        { item: 'Vibration testing', type: 'funding' },
        { item: 'Aluminum for the frame', type: 'materials' }
      ]
    }

  ]
};
