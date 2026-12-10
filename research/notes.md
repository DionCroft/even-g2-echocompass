# Research Notes

EchoCompass started from the idea of playful sound hunting, but the public MVP is framed as an acoustic scanning utility.

The important design constraint is mono audio. Without separate microphone channels, the app cannot honestly claim true direction-of-arrival. The head-sweep workflow turns the user's motion into a practical approximation: sample loudness over time, then report the sweep bin where the sound was loudest.
