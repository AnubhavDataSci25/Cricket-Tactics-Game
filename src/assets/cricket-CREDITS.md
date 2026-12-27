# Cricket motion tracks

[High Beach CC v Woodford Wells CC at High Beach, Essex, England, off drive, square drive and cut shots 1](https://commons.wikimedia.org/wiki/File:High_Beach_CC_v_Woodford_Wells_CC_at_High_Beach,_Essex,_England_off_drive_square_drive_and_cut_shots_1.webm) by Acabashi is the source video for `cricket.json`.

The adapted tracks are distributed under [Creative Commons Attribution-ShareAlike 4.0](https://creativecommons.org/licenses/by-sa/4.0/). MediaPipe Pose estimated hip-relative joints for the drive, delivery and wicketkeeper movement from one camera. The extraction scripts crop the athletes, correct axes and intermittent left/right swaps, interpolate missing samples, smooth the tracks and quantize them to millimetres. The game blends these estimates with simulated contact, release and footwork.

To reproduce the data with the 1920 × 1080 source, install MediaPipe 0.10.21, OpenCV and NumPy, then run `python tools/track-cricket.py path/to/video.webm` and `python tools/bake-cricket.py` from the project directory.
