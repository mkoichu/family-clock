i want to create a simple PWA app for my grandparent that shows the location of different people in our family.

=== REQUIREMENTS: ===
1. There will be a simple login screen where my grandparents and me will be able to access the app with a simple gmail authentication 
* my email: michaelkoichu@gmail.com
* my grandparents' emails: mkoichu@gmail.com lkoichu@gmail.com
* in the future there should be an easy way to give access to more gmail accounts or cancel this access.. 
* michaelkoichu@gmail.com should always remain as admin
* after the person is logged in they should stay logged in unless explicitly logged out.
2.  There will be an easy option to send an invitation to people either via gmail, or whatsapp or simply copying the invitation link and sending it in any other way.
* The invited person will then be able to join and accept google to give out his gps location in realtime or deny the invitation.
* a family member who accepted the invitation should also have the option in the future to retract the access he granted and stop the live tracking, via the same invitation link
3. A family member that accepted the invitation will be added to the PWA app and their location will be shown in the app in the 3 main layouts:
    3.1 List - there will be a list of users beside each user will be the name of the city and place they are in and even a picture if the place is known in google map (like a restaurant)
    3.2 Map - there will be a map provided by google and the icon  of all the family members will be shown on that map
    * the user of the app will be able to zoom in and out and move around and also search the family member by name which then will show them specifically in the center of the screen.
    * also there will be an option to see the minimal circumference the encompass all the family members on the map exactly
    3.3 Clock - similar to the Weasley Clock from harry potter, there will be a cool and fun clock with a clock hand for each family member that will be pointing to a different place, on the clock's circumference depending on their location
4. The users of the app (my grandparents and me (the admin)) will be able to click on each family member and edit the following things:
    4.1 Their name
    4.2 Their email
    4.3 Their phone number
    4.4 Their image/icon
    4.5 And their main addresses: Home, Work
5. Also the users of the app will be able to add special places places and placing them on the map, so that when the family member is within a close enough radius in all the layout this place will be shown next to their name both as a label and in as an icon/image on the map. 



==> Follow the best coding, design and architectural practices, conventions, methods and principles.. and create a full implementation plan for this app with the full software stack, libraries, services. Let me know if i need to provide certain authentications or credentials.

=== IMPORTANT IMPLEMENTATION GUIDELINES: ===
0. Make sure to first create a clear and robust bare-bone skeleton infrastructure for this project with all the necessary libraries, software stack dependencies and architectural dependencies. and commit and push it to github.. after that make sure that you periodically review your changes and push them via separate commits to github.
1. robust - and can run for days without turning off, follow the SOLID principles and make sure that the app is modular and robust and also flexible and that it's easy to make changes and add new features. make sure the code is coherent, cohesive, elegant and follows all the best coding,and design practices, conventions, methods and principles.
2. scalable - can track up to 30 people
3. precise -  can precisely and accurately track the people that accepted the invitation in realtime
4. High quality UI/UX - very elegant, simple and easy to read, use and understand.. but also fun and even magical, like in harry potter
* Don't forget that it's for my grandparents so all labels, icons and other UI elements should be very clear and easy to see and use, the gui should be very intuitive, elegant, simple, organized, and fun.
5. Make sure that it's free and that no external hosting is needed.. and my grandparents can easily use it on their pc and phone at any time for a long period of time
6. Make sure that the app is secure, and that there are no bugs, potential bugs, errors, discrepancies, duplications, memory leaks, and so on.
7. The app should be responsive and reactive and low latency high fps.
8. create many frontend and backend tests to test all possible use-cases and run them all until the pass. 
9. after they all pass create a regression test system that includes them all and it's easy to run in the future and add new tests that test new features and use cases and produces and easy to read and understand regression report in a form of an clear, cool and elegant html file. 
