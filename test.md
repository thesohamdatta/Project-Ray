Hi Soham,

Thank you for confirming that the kit arrived intact. Here is your technical test. Your 48-hour window starts when you receive this email. At QWR we work with AI tools every day, so this test is designed to be done with them. We are not checking whether you can work without AI. We want to see how you work with it.

Test	Motion Sensor over Bluetooth (Prototype Engineering, Entry)
Submit by	Within 48 hours of receiving this email (about two days of work)

How this test works
Any AI tool is allowed: Claude, ChatGPT, Gemini, Cursor, Copilot, image tools, CAD plug-ins and so on. The only thing not allowed is another person doing the work for you.
Plan on about two days of work within your 48-hour window, split however you like, and submit before it ends.
Some details in a brief like this are easy for an AI to get wrong. Checking its answers against real sources and real measurements is part of the job.
The task
Build a small, battery-powered motion-tracking prototype, the kind we would make in a week to test an idea: read a motion sensor with a microcontroller, work out its orientation, stream it over Bluetooth at 50 updates per second, show it live on screen in a GUI with a 3D model that moves with the board, and put it all in a 3D-printable enclosure running on 3 AA cells in the battery holder we provided.

The kit you received has the ESP32 board, the MPU-6050 sensor, the AA battery holder and a set of other parts. You need your own 3 AA alkaline cells, a soldering iron and your own AI tool subscription. Choose the parts your design needs, and say in your report which ones you used and why.

What we give you
Microcontroller	µEDesign µEC3 (ESP32-C3-WROOM-02) development board, in the kit
Sensor	MPU-6050 3-axis accelerometer and gyro module, in the kit
Battery for the enclosure	3 × AA battery holder with on/off switch, in the kit. Bring your own 3 AA alkaline cells. Measure the holder or take its size from the listing
Board and sensor sizes	Take them from the datasheet or listing for the exact parts you choose, and give the source
Requirements
Read the sensor and calculate orientation (roll, pitch, yaw or a quaternion). Explain how you deal with sensor drift, and include a calibration routine at start-up.
Stream orientation at 50 updates per second and prove the real rate with a timestamped log from the receiving side, recorded for at least 5 minutes.
A live viewer with a GUI on a PC or phone that displays a 3D model moving with the board in real time. The model can be a simple object that stands in for the device (a box or similar), as long as its motion on screen matches the board's motion relative to the real world. The representation must be to scale: a 30° tilt of the board shows as a 30° tilt of the model, against fixed reference axes or a grid. The GUI must also show the live roll, pitch and yaw values in degrees, updating in real time and matching the model.
Measure or estimate drift over 10 minutes with the board held still, and report it.
A wiring diagram showing every connection, including the battery pack, reverse-polarity protection, power switch and voltage regulation.
A power budget: current drawn in each state (from measurement or datasheets, with sources) and the resulting battery life, taking into account how the AA pack's voltage falls as it discharges.
An enclosure that fits the board, the sensor and the AA battery holder, with access to the USB-C port, the battery cover and the switch, printable on a normal FDM 3D printer. Print it and test the fit if you have access to a printer.
Code in a Git repository with a README explaining how to build, flash and run it.
What to submit
Firmware repository (GitHub link) with the README, plus the viewer code.
Wiring diagram (image or PDF).
Enclosure file (STEP) and, if printed, photos of the assembled prototype.
Short report (2 pages): rate log results, drift results, power budget, which kit parts you used and why, and what you would change in the next version.
Demo video (up to 3 minutes) showing the live viewer following the board, and the rate log.
Your complete AI chat or session logs, exported or screen-recorded. Please do not edit them.
A one-page note titled "How I worked", listing every AI tool you used, every MCP server, connector or plug-in, every Git repository, template or prompt library you started from, and any scripts or automations you built along the way.
Returning the kit



After you submit: live defence
We will book a 30-minute video call. You will walk us through your work, then we will change one requirement on the spot and ask you to rework that part live with your own tools. Please have your working setup ready to share on screen.

Good to know
This brief and anything we send with it are confidential. Please do not post them publicly.
Your submission is used only to assess your application.
If anything in the brief is unclear, make a reasonable assumption, write it down in your "How I worked" note, and carry on.
We look forward to seeing your work.




**1. What You Need to Provide Yourself**

1. **Batteries:** 3 AA alkaline cells for the battery holder (not included in the kit).
2. **Soldering Tools:** A soldering iron and solder (some modules come without header pins fitted, and soldering tools are not included).
3. **Software & Hardware:** Your own AI tool subscription (Claude, ChatGPT, Cursor, Copilot, or similar) and a laptop with a USB-C cable for the board.

**2. When the Box Arrives**
4. Open the box and count every item against Page 1. Tick **Received** for each matching line, fill in and sign **Box 2** at the bottom of Page 1, and inspect the boards, modules, and battery holder for damage.
5. **Within 24 hours**, email `hr` with the subject line: `QWR Technical Test - Kit Received - [Your Full Name]`. State that everything arrived, or list anything missing or damaged with a photo (missing/damaged items are replaced before your test starts).
6. After confirming receipt, QWR will email a link to choose your start time. Your **48-hour window** begins only at the time you choose, when the brief reaches you. Do not start building before then.

**3. During the Test**
7. You do not have to use every item. Choose the parts your design needs, check each one against its datasheet or listing before use, and explain in your report which items you used and why.
8. Fit the AA cells according to the holder markings, keep the holder switch **off** while wiring or rewiring, and never recharge, short-circuit, or mix old and new cells. Touch a grounded metal object before handling static-sensitive boards.
9. If anything about the kit is unclear, email `hr____`. If you have to make an assumption, record it in your **"How I worked"** note and continue.
10. Send your test submission to `hr____` before your 48 hours end, using the subject line: `QWR Technical Test - Submission - [Your Full Name]`.

v