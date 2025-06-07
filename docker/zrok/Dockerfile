# Use a base image (e.g., Alpine or Ubuntu)
FROM alpine:latest

# Install necessary packages
RUN apk add --no-cache zrok

# Expose the required port (change as needed)
EXPOSE 8080

# Set the command to run Zrok
CMD ["zrok", "start"]